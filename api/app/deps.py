from __future__ import annotations

from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from .supa import Supabase

bearer = HTTPBearer(auto_error=False, description="Supabase access token from /auth/login")


async def get_token(cred: HTTPAuthorizationCredentials | None = Depends(bearer)) -> str:
    if cred is None or not cred.credentials:
        raise HTTPException(401, "Missing bearer token")
    return cred.credentials


async def get_db(token: str = Depends(get_token)) -> Supabase:
    return Supabase(token)


def anon_db() -> Supabase:
    return Supabase()


class CurrentUser(BaseModel):
    user_id: int
    auth_id: str
    full_name: str
    email: str
    phone: str | None = None
    role: str
    account_status: str


async def get_current_user(db: Supabase = Depends(get_db)) -> CurrentUser:
    auth_user = await db.auth("/user", method="GET")  # also validates the token
    rows = await db.select("users", {
        "select": "user_id,auth_id,full_name,email,phone,role,account_status",
        "auth_id": f"eq.{auth_user['id']}",
        "limit": 1,
    })
    if not rows:
        raise HTTPException(403, "Profile not found for this account")
    user = CurrentUser(**rows[0])
    if user.account_status != "Active":
        raise HTTPException(403, "This account is suspended")
    return user


def require_role(*roles: str):
    async def checker(user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
        if user.role not in roles:
            raise HTTPException(403, f"This action requires the role: {' or '.join(roles)}")
        return user

    return checker


async def _require_verified_profile(table: str, what: str, user: CurrentUser, db: Supabase) -> CurrentUser:
    rows = await db.select(table, {
        "select": "user_id", "user_id": f"eq.{user.user_id}",
        "verification_status": "eq.Verified", "limit": 1})
    if not rows:
        raise HTTPException(403, f"This action requires a verified {what} account")
    return user


async def require_seller(user: CurrentUser = Depends(get_current_user),
                         db: Supabase = Depends(get_db)) -> CurrentUser:
    """One account can be customer, seller and driver at once, so access follows the
    verified seller profile (not the single `users.role` value)."""
    return await _require_verified_profile("sellers", "seller", user, db)


async def require_driver(user: CurrentUser = Depends(get_current_user),
                         db: Supabase = Depends(get_db)) -> CurrentUser:
    return await _require_verified_profile("delivery_drivers", "driver", user, db)
