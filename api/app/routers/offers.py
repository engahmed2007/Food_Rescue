from __future__ import annotations

import math
import re
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query

from ..deps import anon_db
from ..supa import Supabase

router = APIRouter(tags=["Offers"])

OFFER_SELECT = (
    "product_id,product_name,description,original_price,discounted_price,quantity_available,"
    "expiry_datetime,pickup_deadline,status,created_at,"
    "category:categories(category_id,category_name),"
    "seller:sellers(seller_id,business_name,business_type),"
    "location:seller_locations(location_id,location_name,city,district,street,latitude,longitude),"
    "images:product_images(image_url,is_primary)"
)


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dphi, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def shape(item: dict) -> dict:
    orig, disc = float(item["original_price"]), float(item["discounted_price"])
    item["discount_percent"] = round((1 - disc / orig) * 100) if orig > 0 else 0
    return item


@router.get("/categories")
async def categories(db: Supabase = Depends(anon_db)):
    return await db.select("categories", {"select": "category_id,category_name", "order": "category_name.asc"})


@router.get("/offers")
async def list_offers(
    q: str | None = Query(None, max_length=60, description="Search in the product name"),
    category_id: int | None = Query(None, gt=0),
    max_price: float | None = Query(None, gt=0),
    city: str | None = Query(None, max_length=80),
    sort: Literal["expiry", "price", "newest"] = "expiry",
    lat: float | None = Query(None, ge=-90, le=90),
    lng: float | None = Query(None, ge=-180, le=180),
    radius_km: float = Query(10, gt=0, le=200),
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    db: Supabase = Depends(anon_db),
):
    """Live surplus offers (available, not expired). Pass `lat` + `lng` to search nearby."""
    if (lat is None) != (lng is None):
        raise HTTPException(422, "Send both lat and lng, or neither")

    params: list[tuple[str, str]] = [
        ("select", OFFER_SELECT),
        ("status", "eq.Available"),
        ("quantity_available", "gt.0"),
        ("or", f"(expiry_datetime.is.null,expiry_datetime.gt.{now_iso()})"),
    ]
    if q:
        cleaned = re.sub(r"[%*,()\\]", " ", q).strip()
        if cleaned:
            params.append(("product_name", f"ilike.*{cleaned}*"))
    if category_id:
        params.append(("category_id", f"eq.{category_id}"))
    if max_price:
        params.append(("discounted_price", f"lte.{max_price}"))
    if city:
        cleaned_city = re.sub(r"[%*,()\\]", " ", city).strip()
        locs = await db.select("seller_locations", {
            "select": "location_id", "is_active": "eq.true", "city": f"ilike.{cleaned_city}", "limit": 500})
        if not locs:
            return {"items": [], "count": 0, "limit": limit, "offset": offset}
        ids = ",".join(str(r["location_id"]) for r in locs)
        params.append(("location_id", f"in.({ids})"))

    order = {"expiry": "expiry_datetime.asc.nullslast", "price": "discounted_price.asc",
             "newest": "created_at.desc"}[sort]
    params.append(("order", order))

    if lat is not None and lng is not None:
        params.append(("limit", "500"))
        rows = await db.select("products", params)
        nearby = []
        for item in rows:
            loc = item.get("location") or {}
            if loc.get("latitude") is None or loc.get("longitude") is None:
                continue
            d = haversine_km(lat, lng, float(loc["latitude"]), float(loc["longitude"]))
            if d <= radius_km:
                item["distance_km"] = round(d, 2)
                nearby.append(item)
        nearby.sort(key=lambda i: i["distance_km"])
        page = nearby[offset: offset + limit]
        return {"items": [shape(i) for i in page], "count": len(nearby), "limit": limit, "offset": offset}

    params += [("limit", str(limit)), ("offset", str(offset))]
    rows = await db.select("products", params)
    return {"items": [shape(i) for i in rows], "count": len(rows), "limit": limit, "offset": offset}


@router.get("/offers/{product_id}")
async def get_offer(product_id: int, db: Supabase = Depends(anon_db)):
    rows = await db.select("products", {"select": OFFER_SELECT, "product_id": f"eq.{product_id}", "limit": 1})
    if not rows:
        raise HTTPException(404, "Offer not found")
    return shape(rows[0])
