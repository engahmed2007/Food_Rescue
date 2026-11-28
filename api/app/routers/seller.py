from __future__ import annotations

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query

from ..deps import CurrentUser, get_current_user, get_db, require_seller
from .. import ml
from ..schemas import DiscountRequest, LocationIn, OfferCreate, OfferUpdate, SellerApply, SellerOrderStatus, SellerUpdate
from ..supa import Supabase

router = APIRouter(prefix="/seller", tags=["Seller"])

seller_only = require_seller

PRODUCT_SELECT = ("product_id,product_name,description,category_id,location_id,original_price,"
                  "discounted_price,quantity_available,expiry_datetime,pickup_deadline,status,created_at,"
                  "images:product_images(image_url,is_primary)")

ORDER_SELECT = (
    "seller_order_id,order_id,fulfillment_method,fulfillment_status,items_subtotal,delivery_fee,created_at,"
    "order:orders(order_number,order_status,payment_status,customer_notes),"
    "items:order_items(quantity,unit_price,subtotal,product:products(product_name)),"
    "address:addresses(city,district,street,building_number,floor_number,apartment_number,delivery_notes)"
)

FLOW = ["Pending", "Preparing", "Ready", "Completed"]


async def my_seller(db: Supabase, user: CurrentUser) -> dict:
    rows = await db.select("sellers", {
        "select": "seller_id,business_name,business_type,description,verification_status",
        "user_id": f"eq.{user.user_id}", "limit": 1})
    if not rows:
        raise HTTPException(403, "No seller profile for this account")
    return rows[0]


@router.post("/apply", status_code=201)
async def apply(body: SellerApply, user: CurrentUser = Depends(get_current_user),
                db: Supabase = Depends(get_db)):
    """A customer asks to become a seller. The admin must verify the request; the role changes then."""
    existing = await db.select("sellers", {"select": "seller_id", "user_id": f"eq.{user.user_id}", "limit": 1})
    if existing:
        raise HTTPException(409, "You already have a seller profile")
    rows = await db.insert("sellers", {**body.model_dump(exclude_none=True), "user_id": user.user_id})
    return rows[0]


@router.get("/me")
async def me(user: CurrentUser = Depends(seller_only), db: Supabase = Depends(get_db)):
    return await my_seller(db, user)


@router.patch("/me")
async def update_me(body: SellerUpdate, user: CurrentUser = Depends(seller_only),
                    db: Supabase = Depends(get_db)):
    """Edit the business name, type and description."""
    values = body.model_dump(exclude_unset=True)
    if not values:
        raise HTTPException(422, "Nothing to update")
    seller = await my_seller(db, user)
    rows = await db.update("sellers", values, {"seller_id": f"eq.{seller['seller_id']}"})
    if not rows:
        raise HTTPException(404, "Seller profile not found")
    return rows[0]


# ---------------- locations ----------------
@router.get("/locations")
async def list_locations(user: CurrentUser = Depends(seller_only), db: Supabase = Depends(get_db)):
    seller = await my_seller(db, user)
    return await db.select("seller_locations", {"select": "*", "seller_id": f"eq.{seller['seller_id']}",
                                                "order": "location_id.asc"})


@router.post("/locations", status_code=201)
async def create_location(body: LocationIn, user: CurrentUser = Depends(seller_only),
                          db: Supabase = Depends(get_db)):
    seller = await my_seller(db, user)
    rows = await db.insert("seller_locations", {**body.model_dump(exclude_none=True),
                                                "seller_id": seller["seller_id"], "is_active": True})
    return rows[0]


# ---------------- offers ----------------
@router.get("/offers")
async def my_offers(status: Literal["Available", "Sold Out", "Expired", "Hidden"] | None = None,
                    user: CurrentUser = Depends(seller_only), db: Supabase = Depends(get_db)):
    seller = await my_seller(db, user)
    params = {"select": PRODUCT_SELECT, "seller_id": f"eq.{seller['seller_id']}", "order": "product_id.desc"}
    if status:
        params["status"] = f"eq.{status}"
    return await db.select("products", params)


@router.post("/offers", status_code=201)
async def create_offer(body: OfferCreate, user: CurrentUser = Depends(seller_only),
                       db: Supabase = Depends(get_db)):
    seller = await my_seller(db, user)
    row = {
        "seller_id": seller["seller_id"],
        "location_id": body.location_id,
        "category_id": body.category_id,
        "product_name": body.product_name,
        "description": body.description,
        "original_price": body.original_price,
        "discounted_price": body.discounted_price,
        "quantity_available": body.quantity_available,
        "expiry_datetime": body.expiry_datetime.isoformat(),
        "pickup_deadline": body.pickup_deadline.isoformat() if body.pickup_deadline else None,
        "status": "Available",
    }
    created = (await db.insert("products", row))[0]
    if body.image_urls:
        await db.insert("product_images", [
            {"product_id": created["product_id"], "image_url": str(u), "is_primary": i == 0}
            for i, u in enumerate(body.image_urls)])
    return created


@router.patch("/offers/{product_id}")
async def update_offer(product_id: int, body: OfferUpdate, user: CurrentUser = Depends(seller_only),
                       db: Supabase = Depends(get_db)):
    seller = await my_seller(db, user)
    values = body.model_dump(mode="json", exclude_unset=True)
    if not values:
        raise HTTPException(422, "Nothing to update")
    current = await db.select("products", {"select": "status", "product_id": f"eq.{product_id}",
                                           "seller_id": f"eq.{seller['seller_id']}", "limit": 1})
    if not current:
        raise HTTPException(404, "Offer not found")
    # Keep the status consistent with stock and expiry
    if "status" not in values:
        qty = values.get("quantity_available")
        if qty == 0:
            values["status"] = "Sold Out"
        elif current[0]["status"] == "Sold Out" and (qty or 0) > 0:
            values["status"] = "Available"
        elif current[0]["status"] == "Expired" and "expiry_datetime" in values:
            values["status"] = "Available"
    rows = await db.update("products", values, {"product_id": f"eq.{product_id}",
                                                "seller_id": f"eq.{seller['seller_id']}"})
    if not rows:
        raise HTTPException(404, "Offer not found")
    return rows[0]


@router.delete("/offers/{product_id}")
async def hide_offer(product_id: int, user: CurrentUser = Depends(seller_only),
                     db: Supabase = Depends(get_db)):
    """Offers are hidden, not deleted, so old orders keep their history."""
    seller = await my_seller(db, user)
    rows = await db.update("products", {"status": "Hidden"}, {
        "product_id": f"eq.{product_id}", "seller_id": f"eq.{seller['seller_id']}"})
    if not rows:
        raise HTTPException(404, "Offer not found")
    return {"product_id": product_id, "status": "Hidden"}


# ---------------- orders ----------------
@router.get("/orders")
async def my_orders(status: Literal["Pending", "Preparing", "Ready", "Completed", "Cancelled"] | None = None,
                    limit: int = Query(50, ge=1, le=200),
                    user: CurrentUser = Depends(seller_only), db: Supabase = Depends(get_db)):
    seller = await my_seller(db, user)
    params = {"select": ORDER_SELECT, "seller_id": f"eq.{seller['seller_id']}",
              "order": "created_at.desc", "limit": limit}
    if status:
        params["fulfillment_status"] = f"eq.{status}"
    return await db.select("seller_orders", params)


@router.patch("/orders/{seller_order_id}/status")
async def set_order_status(seller_order_id: int, body: SellerOrderStatus,
                           user: CurrentUser = Depends(seller_only), db: Supabase = Depends(get_db)):
    """Move an order forward: Pending -> Preparing -> Ready -> Completed.
    The customer's order status (and cash payment) follows automatically."""
    seller = await my_seller(db, user)
    rows = await db.select("seller_orders", {"select": "fulfillment_status",
                                             "seller_order_id": f"eq.{seller_order_id}",
                                             "seller_id": f"eq.{seller['seller_id']}", "limit": 1})
    if not rows:
        raise HTTPException(404, "Order not found")
    current = rows[0]["fulfillment_status"]
    if current not in FLOW:
        raise HTTPException(409, f"This order is {current} and cannot be changed")
    if FLOW.index(body.status) <= FLOW.index(current):
        raise HTTPException(409, f"Cannot go from {current} to {body.status}")
    updated = await db.update("seller_orders", {"fulfillment_status": body.status}, {
        "seller_order_id": f"eq.{seller_order_id}", "seller_id": f"eq.{seller['seller_id']}"})
    if not updated:
        raise HTTPException(404, "Order not found")
    return {"seller_order_id": seller_order_id, "fulfillment_status": body.status}


# ---------------- ML: surplus forecast + smart pricing ----------------
@router.get("/forecast")
async def my_forecast(days: int = Query(7, ge=1, le=7),
                      category_id: int | None = Query(None, gt=0),
                      user: CurrentUser = Depends(seller_only), db: Supabase = Depends(get_db)):
    """Expected surplus units per category for the coming days (with a low-high range).
    Forecasts are produced offline by the ML job and loaded into `surplus_forecasts`."""
    seller = await my_seller(db, user)
    today = datetime.now(ml.CAIRO).date()
    last = today.fromordinal(today.toordinal() + days - 1)
    params = [("select", "category_id,forecast_date,predicted,low,high,model_version,generated_at"),
              ("seller_id", f"eq.{seller['seller_id']}"),
              ("forecast_date", f"gte.{today.isoformat()}"), ("forecast_date", f"lte.{last.isoformat()}"),
              ("order", "category_id.asc,forecast_date.asc")]
    if category_id:
        params.append(("category_id", f"eq.{category_id}"))
    rows = await db.select("surplus_forecasts", params)
    names = {c["category_id"]: c["category_name"]
             for c in await db.select("categories", {"select": "category_id,category_name"})}
    grouped: dict[int, dict] = {}
    for r in rows:
        g = grouped.setdefault(r["category_id"], {"category_id": r["category_id"],
                                                  "category_name": names.get(r["category_id"]), "days": []})
        g["days"].append({"date": r["forecast_date"], "predicted": r["predicted"], "low": r["low"], "high": r["high"]})
    return {
        "seller_id": seller["seller_id"],
        "from": today.isoformat(), "to": last.isoformat(),
        "model_version": rows[0]["model_version"] if rows else None,
        "generated_at": max((r["generated_at"] for r in rows if r.get("generated_at")), default=None),
        "items": list(grouped.values()),
        "message": None if rows else "No forecast for these dates yet. Forecasts are refreshed by the ML job.",
    }


@router.post("/offers/recommend-discount")
async def recommend_discount(body: DiscountRequest, user: CurrentUser = Depends(seller_only),
                             db: Supabase = Depends(get_db)):
    """Suggest a discount for an offer, in two modes: highest revenue, or rescue the most food.
    The seller decides; this endpoint creates nothing."""
    seller = await my_seller(db, user)
    cats = await db.select("categories", {"select": "category_name", "category_id": f"eq.{body.category_id}", "limit": 1})
    if not cats:
        raise HTTPException(404, "Category not found")
    try:
        return ml.recommend(
            seller_id=seller["seller_id"], seller_type=seller.get("business_type"),
            category_name=cats[0]["category_name"], original_price=body.original_price,
            quantity=body.quantity, expiry=body.expiry_datetime, rain=body.rain, temp_c=body.temp_c)
    except ImportError:
        raise HTTPException(503, "The pricing model is not installed on this server")
