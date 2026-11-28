from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends

from ..deps import CurrentUser, get_db, require_role
from ..schemas import AssignDriver, ReviewDecision
from ..supa import Supabase

router = APIRouter(prefix="/admin", tags=["Admin"])

admin_only = require_role("Admin")

Status = Literal["Pending", "Verified", "Rejected"]


@router.get("/sellers")
async def sellers(status: Status | None = "Pending", user: CurrentUser = Depends(admin_only),
                  db: Supabase = Depends(get_db)):
    params = {"select": "seller_id,user_id,business_name,business_type,description,verification_status,created_at",
              "order": "created_at.desc", "limit": 200}
    if status:
        params["verification_status"] = f"eq.{status}"
    return await db.select("sellers", params)


@router.post("/sellers/{seller_id}/review")
async def review_seller(seller_id: int, body: ReviewDecision, user: CurrentUser = Depends(admin_only),
                        db: Supabase = Depends(get_db)):
    """Verify or reject a seller. A verified seller's account role becomes Seller automatically."""
    await db.rpc("admin_review_seller", {"p_seller_id": seller_id, "p_status": body.status})
    return {"seller_id": seller_id, "verification_status": body.status}


@router.get("/drivers")
async def drivers(status: Status | None = "Pending", user: CurrentUser = Depends(admin_only),
                  db: Supabase = Depends(get_db)):
    params = {"select": "driver_id,user_id,full_name,phone,vehicle_type,availability_status,verification_status",
              "order": "driver_id.desc", "limit": 200}
    if status:
        params["verification_status"] = f"eq.{status}"
    return await db.select("delivery_drivers", params)


@router.post("/drivers/{driver_id}/review")
async def review_driver(driver_id: int, body: ReviewDecision, user: CurrentUser = Depends(admin_only),
                        db: Supabase = Depends(get_db)):
    await db.rpc("admin_review_driver", {"p_driver_id": driver_id, "p_status": body.status})
    return {"driver_id": driver_id, "verification_status": body.status}


@router.get("/deliveries")
async def unassigned_deliveries(user: CurrentUser = Depends(admin_only), db: Supabase = Depends(get_db)):
    return await db.select("deliveries", {
        "select": "delivery_id,seller_order_id,delivery_status,delivery_address_id,assigned_at",
        "delivery_status": "eq.Unassigned", "order": "delivery_id.asc", "limit": 200})


@router.post("/deliveries/{delivery_id}/assign")
async def assign_driver(delivery_id: int, body: AssignDriver, user: CurrentUser = Depends(admin_only),
                        db: Supabase = Depends(get_db)):
    await db.rpc("admin_assign_driver", {"p_delivery_id": delivery_id, "p_driver_id": body.driver_id})
    return {"delivery_id": delivery_id, "driver_id": body.driver_id, "delivery_status": "Assigned"}


@router.get("/stats")
async def stats(user: CurrentUser = Depends(admin_only), db: Supabase = Depends(get_db)):
    """Impact numbers for the dashboard: items rescued, money saved, orders, offers, people, last 7 days."""
    return await db.rpc("admin_impact_stats", {})


@router.get("/refunds")
async def pending_refunds(user: CurrentUser = Depends(admin_only), db: Supabase = Depends(get_db)):
    return await db.select("refunds", {
        "select": "refund_id,amount,reason,refund_status,created_at,"
                  "payments(payment_method,orders(order_number))",
        "refund_status": "eq.Pending", "order": "created_at.asc", "limit": 200})


@router.post("/refunds/{refund_id}/complete")
async def complete_refund(refund_id: int, user: CurrentUser = Depends(admin_only),
                          db: Supabase = Depends(get_db)):
    """Confirm that the money was returned to the customer."""
    await db.rpc("admin_complete_refund", {"p_refund_id": refund_id})
    return {"refund_id": refund_id, "refund_status": "Completed"}
