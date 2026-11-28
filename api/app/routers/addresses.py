from fastapi import APIRouter, Depends, HTTPException

from ..deps import CurrentUser, get_current_user, get_db
from ..schemas import AddressIn, AddressUpdate
from ..supa import Supabase

router = APIRouter(prefix="/addresses", tags=["Addresses"])

COLS = ("address_id,address_label,city,district,street,building_number,floor_number,"
        "apartment_number,delivery_notes,latitude,longitude")


@router.get("")
async def list_addresses(user: CurrentUser = Depends(get_current_user), db: Supabase = Depends(get_db)):
    return await db.select("addresses", {"select": COLS, "user_id": f"eq.{user.user_id}",
                                         "order": "address_id.desc"})


@router.post("", status_code=201)
async def create_address(body: AddressIn, user: CurrentUser = Depends(get_current_user),
                         db: Supabase = Depends(get_db)):
    rows = await db.insert("addresses", {**body.model_dump(exclude_none=True), "user_id": user.user_id})
    return rows[0]


@router.patch("/{address_id}")
async def update_address(address_id: int, body: AddressUpdate,
                         user: CurrentUser = Depends(get_current_user), db: Supabase = Depends(get_db)):
    values = body.model_dump(exclude_unset=True)
    if not values:
        raise HTTPException(422, "Nothing to update")
    rows = await db.update("addresses", values,
                           {"address_id": f"eq.{address_id}", "user_id": f"eq.{user.user_id}"})
    if not rows:
        raise HTTPException(404, "Address not found")
    return rows[0]


@router.delete("/{address_id}", status_code=204)
async def delete_address(address_id: int, user: CurrentUser = Depends(get_current_user),
                         db: Supabase = Depends(get_db)):
    """An address already used by an order cannot be deleted (409): keep it for the order history."""
    rows = await db.delete("addresses", {"address_id": f"eq.{address_id}", "user_id": f"eq.{user.user_id}"})
    if not rows:
        raise HTTPException(404, "Address not found")
