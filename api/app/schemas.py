from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, EmailStr, Field, HttpUrl, model_validator


def _aware(dt: datetime | None) -> datetime | None:
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


# ---------------- auth ----------------
class SignUp(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    full_name: str = Field(min_length=2, max_length=100)


class Login(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


class Refresh(BaseModel):
    refresh_token: str = Field(min_length=10)


# ---------------- offers ----------------
class OfferCreate(BaseModel):
    product_name: str = Field(min_length=2, max_length=150)
    description: str | None = Field(None, max_length=1000)
    category_id: int = Field(gt=0)
    location_id: int = Field(gt=0)
    original_price: float = Field(gt=0, le=1_000_000)
    discounted_price: float = Field(ge=0, le=1_000_000)
    quantity_available: int = Field(ge=1, le=10_000)
    expiry_datetime: datetime
    pickup_deadline: datetime | None = None
    image_urls: list[HttpUrl] = Field(default_factory=list, max_length=5)

    @model_validator(mode="after")
    def _check(self):
        self.expiry_datetime = _aware(self.expiry_datetime)
        self.pickup_deadline = _aware(self.pickup_deadline)
        if self.discounted_price > self.original_price:
            raise ValueError("discounted_price cannot be higher than original_price")
        if self.expiry_datetime <= datetime.now(timezone.utc):
            raise ValueError("expiry_datetime must be in the future")
        if self.pickup_deadline and self.pickup_deadline > self.expiry_datetime:
            raise ValueError("pickup_deadline cannot be after expiry_datetime")
        return self


class OfferUpdate(BaseModel):
    product_name: str | None = Field(None, min_length=2, max_length=150)
    description: str | None = Field(None, max_length=1000)
    category_id: int | None = Field(None, gt=0)
    original_price: float | None = Field(None, gt=0, le=1_000_000)
    discounted_price: float | None = Field(None, ge=0, le=1_000_000)
    quantity_available: int | None = Field(None, ge=0, le=10_000)
    expiry_datetime: datetime | None = None
    pickup_deadline: datetime | None = None
    status: Literal["Available", "Hidden"] | None = None

    @model_validator(mode="after")
    def _check(self):
        self.expiry_datetime = _aware(self.expiry_datetime)
        self.pickup_deadline = _aware(self.pickup_deadline)
        if (self.original_price is not None and self.discounted_price is not None
                and self.discounted_price > self.original_price):
            raise ValueError("discounted_price cannot be higher than original_price")
        if self.expiry_datetime and self.pickup_deadline and self.pickup_deadline > self.expiry_datetime:
            raise ValueError("pickup_deadline cannot be after expiry_datetime")
        return self


# ---------------- addresses ----------------
class AddressIn(BaseModel):
    address_label: str | None = Field(None, max_length=50)
    city: str = Field(min_length=2, max_length=80)
    district: str | None = Field(None, max_length=80)
    street: str | None = Field(None, max_length=120)
    building_number: str | None = Field(None, max_length=20)
    floor_number: str | None = Field(None, max_length=20)
    apartment_number: str | None = Field(None, max_length=20)
    delivery_notes: str | None = Field(None, max_length=300)
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)


class AddressUpdate(BaseModel):
    address_label: str | None = Field(None, max_length=50)
    city: str | None = Field(None, min_length=2, max_length=80)
    district: str | None = Field(None, max_length=80)
    street: str | None = Field(None, max_length=120)
    building_number: str | None = Field(None, max_length=20)
    floor_number: str | None = Field(None, max_length=20)
    apartment_number: str | None = Field(None, max_length=20)
    delivery_notes: str | None = Field(None, max_length=300)
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)


# ---------------- orders ----------------
class OrderItem(BaseModel):
    product_id: int = Field(gt=0)
    quantity: int = Field(ge=1, le=100)


class OrderCreate(BaseModel):
    items: list[OrderItem] = Field(min_length=1, max_length=50)
    fulfillment_method: Literal["Pickup", "Delivery"]
    address_id: int | None = Field(None, gt=0)
    customer_notes: str | None = Field(None, max_length=500)
    payment_method: Literal["Card", "Wallet", "Cash"]

    @model_validator(mode="after")
    def _check(self):
        ids = [i.product_id for i in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("A product can only appear once in the cart")
        if self.fulfillment_method == "Delivery" and self.address_id is None:
            raise ValueError("address_id is required for Delivery")
        return self


class ReviewIn(BaseModel):
    order_id: int = Field(gt=0)
    seller_id: int = Field(gt=0)
    rating: int = Field(ge=1, le=5)
    comment: str | None = Field(None, max_length=500)


# ---------------- seller / driver / admin ----------------
class SellerApply(BaseModel):
    business_name: str = Field(min_length=2, max_length=120)
    business_type: str | None = Field(None, max_length=60)
    description: str | None = Field(None, max_length=500)


class LocationIn(BaseModel):
    location_name: str = Field(min_length=2, max_length=120)
    city: str = Field(min_length=2, max_length=80)
    district: str | None = Field(None, max_length=80)
    street: str | None = Field(None, max_length=120)
    building_number: str | None = Field(None, max_length=20)
    latitude: float | None = Field(None, ge=-90, le=90)
    longitude: float | None = Field(None, ge=-180, le=180)


class DiscountRequest(BaseModel):
    """Ask the pricing model what discount to put on an offer before creating it."""
    category_id: int = Field(gt=0)
    original_price: float = Field(gt=0, le=1_000_000)
    quantity: int = Field(ge=1, le=10_000)
    expiry_datetime: datetime
    rain: bool = False
    temp_c: float = Field(24.0, ge=-10, le=55)

    @model_validator(mode="after")
    def _check(self):
        self.expiry_datetime = _aware(self.expiry_datetime)
        if self.expiry_datetime <= datetime.now(timezone.utc):
            raise ValueError("expiry_datetime must be in the future")
        return self


class SellerOrderStatus(BaseModel):
    status: Literal["Preparing", "Ready", "Completed"]


class DriverApply(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    phone: str = Field(min_length=7, max_length=20)
    vehicle_type: str | None = Field(None, max_length=40)


class DriverUpdate(BaseModel):
    availability_status: Literal["Available", "Busy", "Unavailable"]


class DeliveryStatus(BaseModel):
    status: Literal["Picked Up", "In Transit", "Delivered", "Failed"]
    notes: str | None = Field(None, max_length=300)


class ReviewDecision(BaseModel):
    status: Literal["Pending", "Verified", "Rejected"]


class AssignDriver(BaseModel):
    driver_id: int = Field(gt=0)


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=2, max_length=100)
    phone: str | None = Field(None, pattern=r"^[0-9+\s-]{7,20}$")


class EmailChange(BaseModel):
    email: EmailStr


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=72)
    new_password: str = Field(min_length=8, max_length=72)

    @model_validator(mode="after")
    def _different(self):
        if self.new_password == self.current_password:
            raise ValueError("The new password must be different from the current one")
        return self


class SellerUpdate(BaseModel):
    business_name: str | None = Field(None, min_length=2, max_length=120)
    business_type: str | None = Field(None, max_length=60)
    description: str | None = Field(None, max_length=500)
