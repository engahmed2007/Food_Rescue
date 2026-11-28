from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException

from ..deps import CurrentUser, get_current_user, get_db, require_driver
from ..schemas import DeliveryStatus, DriverApply, DriverUpdate
from ..supa import Supabase

router = APIRouter(prefix="/driver", tags=["Driver"])

driver_only = require_driver

DELIVERY_SELECT = (
    "delivery_id,seller_order_id,delivery_status,assigned_at,picked_up_at,delivered_at,delivery_notes,"
    "address:addresses(city,district,street,building_number,floor_number,apartment_number,"
    "delivery_notes,latitude,longitude),"
    "seller_order:seller_orders(seller:sellers(business_name),"
    "location:seller_locations(location_name,city,district,street,latitude,longitude))"
)

NEXT = {
    "Assigned": {"Picked Up", "Failed"},
    "Picked Up": {"In Transit", "Delivered", "Failed"},
    "In Transit": {"Delivered", "Failed"},
}


async def my_driver(db: Supabase, user: CurrentUser) -> dict:
    rows = await db.select("delivery_drivers", {
        "select": "driver_id,full_name,phone,vehicle_type,availability_status,verification_status",
        "user_id": f"eq.{user.user_id}", "limit": 1})
    if not rows:
        raise HTTPException(403, "No driver profile for this account")
    return rows[0]


@router.post("/apply", status_code=201)
async def apply(body: DriverApply, user: CurrentUser = Depends(get_current_user),
                db: Supabase = Depends(get_db)):
    """A customer asks to become a driver. The admin must verify the request; the role changes then."""
    existing = await db.select("delivery_drivers", {"select": "driver_id", "user_id": f"eq.{user.user_id}",
                                                   "limit": 1})
    if existing:
        raise HTTPException(409, "You already have a driver profile")
    rows = await db.insert("delivery_drivers", {**body.model_dump(exclude_none=True), "user_id": user.user_id})
    return rows[0]


@router.get("/me")
async def me(user: CurrentUser = Depends(driver_only), db: Supabase = Depends(get_db)):
    return await my_driver(db, user)


@router.patch("/me")
async def set_availability(body: DriverUpdate, user: CurrentUser = Depends(driver_only),
                           db: Supabase = Depends(get_db)):
    driver = await my_driver(db, user)
    rows = await db.update("delivery_drivers", {"availability_status": body.availability_status},
                           {"driver_id": f"eq.{driver['driver_id']}"})
    return rows[0]


@router.get("/deliveries")
async def my_deliveries(status: Literal["Assigned", "Picked Up", "In Transit", "Delivered", "Failed"] | None = None,
                        user: CurrentUser = Depends(driver_only), db: Supabase = Depends(get_db)):
    driver = await my_driver(db, user)
    params = {"select": DELIVERY_SELECT, "driver_id": f"eq.{driver['driver_id']}",
              "order": "delivery_id.desc", "limit": 100}
    if status:
        params["delivery_status"] = f"eq.{status}"
    return await db.select("deliveries", params)


@router.patch("/deliveries/{delivery_id}/status")
async def set_delivery_status(delivery_id: int, body: DeliveryStatus,
                              user: CurrentUser = Depends(driver_only), db: Supabase = Depends(get_db)):
    driver = await my_driver(db, user)
    rows = await db.select("deliveries", {"select": "delivery_status", "delivery_id": f"eq.{delivery_id}",
                                          "driver_id": f"eq.{driver['driver_id']}", "limit": 1})
    if not rows:
        raise HTTPException(404, "Delivery not found")
    current = rows[0]["delivery_status"]
    if body.status not in NEXT.get(current, set()):
        raise HTTPException(409, f"Cannot go from {current} to {body.status}")
    now = datetime.now(timezone.utc).isoformat()
    values: dict = {"delivery_status": body.status}
    if body.status == "Picked Up":
        values["picked_up_at"] = now
    if body.status == "Delivered":
        values["delivered_at"] = now
    if body.notes:
        values["delivery_notes"] = body.notes
    updated = await db.update("deliveries", values, {"delivery_id": f"eq.{delivery_id}",
                                                     "driver_id": f"eq.{driver['driver_id']}"})
    if not updated:
        raise HTTPException(404, "Delivery not found")
    return updated[0]
