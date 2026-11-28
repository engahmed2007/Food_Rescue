from fastapi import APIRouter, Depends, HTTPException

from ..deps import CurrentUser, anon_db, get_current_user, get_db
from ..schemas import OrderCreate, ReviewIn
from ..supa import Supabase

router = APIRouter(tags=["Orders"])

ORDER_SELECT = (
    "order_id,order_number,order_date,items_subtotal,discount_amount,total_amount,"
    "order_status,payment_status,customer_notes,"
    "payments(payment_method,amount,payment_status),"
    "seller_orders(seller_order_id,fulfillment_method,fulfillment_status,items_subtotal,delivery_fee,"
    "seller:sellers(seller_id,business_name),"
    "location:seller_locations(location_name,city,district,street),"
    "items:order_items(quantity,unit_price,subtotal,product:products(product_id,product_name)),"
    "delivery:deliveries(delivery_status,assigned_at,picked_up_at,delivered_at))"
)


@router.post("/orders", status_code=201)
async def create_order(body: OrderCreate, user: CurrentUser = Depends(get_current_user),
                       db: Supabase = Depends(get_db)):
    """Checkout. Prices, stock and expiry are re-checked inside the database."""
    return await db.rpc("create_marketplace_order", {
        "p_items": [i.model_dump() for i in body.items],
        "p_fulfillment_method": body.fulfillment_method,
        "p_address_id": body.address_id,
        "p_customer_notes": body.customer_notes,
        "p_payment_method": body.payment_method,
    })


@router.get("/orders")
async def my_orders(user: CurrentUser = Depends(get_current_user), db: Supabase = Depends(get_db)):
    return await db.select("orders", {"select": ORDER_SELECT, "customer_id": f"eq.{user.user_id}",
                                      "order": "order_date.desc", "limit": 100})


@router.get("/orders/{order_id}")
async def get_order(order_id: int, user: CurrentUser = Depends(get_current_user),
                    db: Supabase = Depends(get_db)):
    rows = await db.select("orders", {"select": ORDER_SELECT, "order_id": f"eq.{order_id}",
                                      "customer_id": f"eq.{user.user_id}", "limit": 1})
    if not rows:
        raise HTTPException(404, "Order not found")
    return rows[0]


@router.post("/orders/{order_id}/cancel")
async def cancel_order(order_id: int, user: CurrentUser = Depends(get_current_user),
                       db: Supabase = Depends(get_db)):
    """Allowed while the seller has not started preparing. Stock is returned automatically."""
    return await db.rpc("cancel_order", {"p_order_id": order_id})


@router.post("/reviews", status_code=201)
async def create_review(body: ReviewIn, user: CurrentUser = Depends(get_current_user),
                        db: Supabase = Depends(get_db)):
    """Only for a completed order of yours, and only for a seller that was part of it."""
    rows = await db.insert("reviews", {**body.model_dump(exclude_none=True), "customer_id": user.user_id})
    return rows[0]


@router.get("/sellers/{seller_id}/reviews")
async def seller_reviews(seller_id: int, db: Supabase = Depends(anon_db)):
    return await db.select("reviews", {"select": "review_id,rating,comment,created_at",
                                       "seller_id": f"eq.{seller_id}",
                                       "order": "created_at.desc", "limit": 50})
