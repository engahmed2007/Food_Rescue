"""Smart-pricing service: loads the trained model once and turns an offer into a discount suggestion.

The model file was pickled from the module ``pricing`` (see ml_models/pricing.py), so that folder
must be importable as a top-level module before ``joblib.load`` runs.
"""
from __future__ import annotations

import sys
import warnings
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from pathlib import Path

ML_DIR = Path(__file__).resolve().parent.parent / "ml_models"
MODEL_VERSION = "pricing-gbm-v1"

# The model was trained on offers with 2-12 hours left; outside that range it just extrapolates flat.
TRAINED_HOURS = (2.0, 12.0)

# Names in the `categories` table -> the 4 categories the model knows.
CATEGORY_ALIASES = {
    "bakery": "Bakery", "bread": "Bakery", "bakery & bread": "Bakery", "مخبوزات": "Bakery", "مخبز": "Bakery",
    "vegetables": "Vegetables", "veggies": "Vegetables", "خضروات": "Vegetables", "خضار": "Vegetables",
    "fruits": "Fruits", "fruit": "Fruits", "فاكهة": "Fruits", "فواكه": "Fruits",
    "dairy": "Dairy", "dairy products": "Dairy", "ألبان": "Dairy", "البان": "Dairy",
}

# `sellers.business_type` is stored in Arabic by the website ("مخبز", ...) -> the 6 types the model knows.
SELLER_TYPE_ALIASES = {
    "مخبز": "Bakery", "bakery": "Bakery",
    "مطعم": "Restaurant", "restaurant": "Restaurant",
    "كافيه": "Cafe", "cafe": "Cafe",
    "سوبرماركت": "Supermarket", "supermarket": "Supermarket",
    "محل بقالة": "Grocery Store", "بقالة": "Grocery Store", "grocery store": "Grocery Store",
    "محل ألبان": "Dairy Shop", "dairy shop": "Dairy Shop",
}

try:  # Cairo time; falls back to UTC+2 where tzdata is missing (e.g. some Windows installs)
    from zoneinfo import ZoneInfo
    CAIRO = ZoneInfo("Africa/Cairo")
except Exception:  # pragma: no cover
    CAIRO = timezone(timedelta(hours=2))


@lru_cache
def load_model():
    if str(ML_DIR) not in sys.path:
        sys.path.insert(0, str(ML_DIR))
    import joblib
    import pricing  # noqa: F401  (needed so the pickle can find the PricingModel class)

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        return joblib.load(ML_DIR / "pricing_model.joblib")


def normalize_category(name: str | None) -> str | None:
    return CATEGORY_ALIASES.get((name or "").strip().lower())


def normalize_seller_type(name: str | None) -> str | None:
    return SELLER_TYPE_ALIASES.get((name or "").strip().lower())


def is_ramadan(d: datetime) -> int:
    try:
        from hijridate import Gregorian
        return int(Gregorian(d.year, d.month, d.day).to_hijri().month == 9)
    except Exception:
        return 0


def hours_until(expiry: datetime, now: datetime | None = None) -> float:
    now = now or datetime.now(timezone.utc)
    return max((expiry - now).total_seconds() / 3600.0, 0.0)


def recommend(*, seller_id: int, seller_type: str | None, category_name: str | None,
              original_price: float, quantity: int, expiry: datetime,
              rain: bool = False, temp_c: float = 24.0, now: datetime | None = None) -> dict:
    """Return both suggestions (max revenue / max rescue) plus honest notes about model limits."""
    pm = load_model()
    now = now or datetime.now(timezone.utc)
    local = now.astimezone(CAIRO)
    hours_left = round(hours_until(expiry, now), 2)

    category = normalize_category(category_name)
    seller_type = normalize_seller_type(seller_type) or seller_type
    notes: list[str] = []
    if category is None:
        notes.append(f"Category '{category_name}' is not one the model was trained on; the suggestion is less reliable.")
    if seller_id not in pm.maps["seller_id"]:
        notes.append("This seller has no history in the model yet, so the suggestion uses general behaviour.")
    if seller_type not in pm.maps["seller_type"]:
        notes.append("Business type is not one the model knows.")
    if not TRAINED_HOURS[0] <= hours_left <= TRAINED_HOURS[1]:
        notes.append(f"Time left ({hours_left}h) is outside the 2-12h range the model learned from.")
    notes.append("The model was trained on simulated data until real orders are collected; treat it as a starting point.")

    offer = {
        "seller_id": seller_id, "seller_type": seller_type or "", "category": category or (category_name or ""),
        "original_price": float(original_price), "quantity": int(quantity), "hours_left": hours_left,
        "dow": local.weekday(), "is_weekend": int(local.weekday() in (4, 5)),   # Friday & Saturday, as in training
        "is_ramadan": is_ramadan(local), "rain": int(rain), "temp_c": float(temp_c),
    }

    def clean(r: dict) -> dict:
        return {"discount_percent": round(float(r["discount"]) * 100), "price": round(float(r["price"]), 1),
                "expected_sell_through": float(r["expected_sell_through"]),
                "expected_revenue": float(r["expected_revenue"])}

    return {
        "model_version": MODEL_VERSION,
        "hours_left": hours_left,
        "max_revenue": clean(pm.recommend(offer, "revenue")),
        "max_rescue": clean(pm.recommend(offer, "rescue")),
        "notes": notes,
    }
