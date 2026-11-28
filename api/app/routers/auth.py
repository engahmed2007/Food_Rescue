from fastapi import APIRouter, Depends, HTTPException

from ..deps import CurrentUser, anon_db, get_current_user, get_db
from ..schemas import EmailChange, Login, PasswordChange, ProfileUpdate, Refresh, SignUp
from ..supa import Supabase

router = APIRouter(prefix="/auth", tags=["Auth"])


def _tokens(data: dict) -> dict:
    return {
        "access_token": data.get("access_token"),
        "refresh_token": data.get("refresh_token"),
        "expires_in": data.get("expires_in"),
        "token_type": data.get("token_type", "bearer"),
    }


@router.post("/signup", status_code=201)
async def signup(body: SignUp, db: Supabase = Depends(anon_db)):
    """Create a customer account. A `users` row is created automatically by a database trigger."""
    data = await db.auth("/signup", json={
        "email": body.email, "password": body.password,
        "data": {"full_name": body.full_name},
    })
    result = _tokens(data or {})
    result["email"] = body.email
    # When email confirmation is enabled there is no session yet
    result["needs_email_confirmation"] = not result["access_token"]
    return result


@router.post("/login")
async def login(body: Login, db: Supabase = Depends(anon_db)):
    data = await db.auth("/token", params={"grant_type": "password"},
                         json={"email": body.email, "password": body.password})
    result = _tokens(data)
    auth_id = (data.get("user") or {}).get("id")
    if auth_id:
        authed = Supabase(data["access_token"])
        rows = await authed.select("users", {
            "select": "user_id,full_name,email,role", "auth_id": f"eq.{auth_id}", "limit": 1})
        result["user"] = rows[0] if rows else None
    return result


@router.post("/refresh")
async def refresh(body: Refresh, db: Supabase = Depends(anon_db)):
    data = await db.auth("/token", params={"grant_type": "refresh_token"},
                         json={"refresh_token": body.refresh_token})
    return _tokens(data)


@router.get("/me", response_model=CurrentUser)
async def me(user: CurrentUser = Depends(get_current_user)):
    return user


@router.patch("/me", response_model=CurrentUser)
async def update_me(body: ProfileUpdate, user: CurrentUser = Depends(get_current_user),
                    db: Supabase = Depends(get_db)):
    """Change your name or phone."""
    values = body.model_dump(exclude_unset=True)
    if not values:
        raise HTTPException(422, "Nothing to update")
    rows = await db.update("users", values, {"user_id": f"eq.{user.user_id}"})
    if not rows:
        raise HTTPException(404, "Profile not found")
    return CurrentUser(**{**user.model_dump(), **values})


@router.post("/email")
async def change_email(body: EmailChange, user: CurrentUser = Depends(get_current_user),
                       db: Supabase = Depends(get_db)):
    """Ask to change the login email. A confirmation message is sent to the new address;
    the change (and the copy in `users.email`) happens after the link is clicked."""
    if body.email.lower() == user.email.lower():
        raise HTTPException(422, "This is already your email")
    await db.auth("/user", method="PUT", json={"email": body.email})
    return {"message": "Confirmation message sent to the new email", "pending_email": body.email}


@router.post("/password")
async def change_password(body: PasswordChange, user: CurrentUser = Depends(get_current_user),
                          db: Supabase = Depends(get_db), anon: Supabase = Depends(anon_db)):
    """Change password. The current password is verified first."""
    await anon.auth("/token", params={"grant_type": "password"},
                    json={"email": user.email, "password": body.current_password})
    await db.auth("/user", method="PUT", json={"password": body.new_password})
    return {"message": "Password changed"}
