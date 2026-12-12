import json

import pytest
import respx
from fastapi.testclient import TestClient
from httpx import Response
from pydantic import ValidationError

from app.main import app
from app.schemas import OfferCreate, OrderCreate

URL = "https://test.supabase.co"
AUTH = {"Authorization": "Bearer user-token"}


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def as_user(role="Customer", user_id=7):
    respx.get(f"{URL}/auth/v1/user").mock(return_value=Response(200, json={"id": "auth-1"}))
    respx.get(f"{URL}/rest/v1/users").mock(return_value=Response(200, json=[{
        "user_id": user_id, "auth_id": "auth-1", "full_name": "Test User", "email": "t@example.com",
        "phone": None, "role": role, "account_status": "Active"}]))


def offer(pid, orig, disc, lat=None, lng=None):
    return {"product_id": pid, "product_name": f"Item {pid}", "original_price": orig,
            "discounted_price": disc, "location": {"latitude": lat, "longitude": lng}}


# ---------------- public ----------------
def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


@respx.mock
def test_offers_query_and_discount(client):
    route = respx.get(f"{URL}/rest/v1/products").mock(
        return_value=Response(200, json=[offer(1, 100, 40)]))
    r = client.get("/offers", params={"q": "bread", "category_id": 2, "sort": "price"})
    assert r.status_code == 200
    assert r.json()["items"][0]["discount_percent"] == 60
    sent = route.calls.last.request
    p = dict(sent.url.params)
    assert p["status"] == "eq.Available"
    assert p["product_name"] == "ilike.*bread*"
    assert p["category_id"] == "eq.2"
    assert p["order"] == "discounted_price.asc"
    assert "expiry_datetime.gt." in p["or"]
    assert sent.headers["authorization"] == "Bearer anon-key"  # anonymous browsing uses the public key


@respx.mock
def test_offers_search_text_is_sanitised(client):
    route = respx.get(f"{URL}/rest/v1/products").mock(return_value=Response(200, json=[]))
    client.get("/offers", params={"q": "a,b)(*%"})
    assert dict(route.calls.last.request.url.params)["product_name"] == "ilike.*a b*"


@respx.mock
def test_offers_nearby_filters_and_sorts(client):
    respx.get(f"{URL}/rest/v1/products").mock(return_value=Response(200, json=[
        offer(1, 50, 20, 30.10, 31.40),      # ~ 10+ km away
        offer(2, 50, 20, 30.0444, 31.2357),  # at the search point
        offer(3, 50, 20, 31.2, 29.9),        # Alexandria, far
        offer(4, 50, 20, None, None),        # no coordinates
    ]))
    r = client.get("/offers", params={"lat": 30.0444, "lng": 31.2357, "radius_km": 30})
    ids = [i["product_id"] for i in r.json()["items"]]
    assert ids == [2, 1]
    assert r.json()["items"][0]["distance_km"] == 0


def test_offers_needs_both_coordinates(client):
    assert client.get("/offers", params={"lat": 30.0}).status_code == 422


@respx.mock
def test_offer_not_found(client):
    respx.get(f"{URL}/rest/v1/products").mock(return_value=Response(200, json=[]))
    assert client.get("/offers/999").status_code == 404


# ---------------- auth ----------------
@respx.mock
def test_login_returns_tokens_and_profile(client):
    respx.post(f"{URL}/auth/v1/token").mock(return_value=Response(200, json={
        "access_token": "a", "refresh_token": "r", "expires_in": 3600, "token_type": "bearer",
        "user": {"id": "auth-1"}}))
    respx.get(f"{URL}/rest/v1/users").mock(return_value=Response(200, json=[
        {"user_id": 7, "full_name": "T", "email": "t@example.com", "role": "Customer"}]))
    r = client.post("/auth/login", json={"email": "t@example.com", "password": "secret123"})
    assert r.status_code == 200
    body = r.json()
    assert body["access_token"] == "a" and body["user"]["role"] == "Customer"


@respx.mock
def test_login_wrong_password_is_401(client):
    respx.post(f"{URL}/auth/v1/token").mock(return_value=Response(400, json={
        "error_code": "invalid_credentials", "msg": "Invalid login credentials"}))
    r = client.post("/auth/login", json={"email": "t@example.com", "password": "bad"})
    assert r.status_code == 401


def test_protected_route_without_token(client):
    assert client.get("/orders").status_code == 401


# ---------------- orders ----------------
@respx.mock
def test_checkout_sends_cart_to_database_function(client):
    as_user()
    route = respx.post(f"{URL}/rest/v1/rpc/create_marketplace_order").mock(
        return_value=Response(200, json={"success": True, "order_id": 5, "order_number": "ORD-X"}))
    r = client.post("/orders", headers=AUTH, json={
        "items": [{"product_id": 3, "quantity": 2}], "fulfillment_method": "Pickup",
        "payment_method": "Cash"})
    assert r.status_code == 201 and r.json()["order_id"] == 5
    sent = json.loads(route.calls.last.request.content)
    assert sent["p_items"] == [{"product_id": 3, "quantity": 2}]
    assert sent["p_address_id"] is None
    assert route.calls.last.request.headers["authorization"] == "Bearer user-token"


@respx.mock
def test_checkout_business_error_is_400_with_message(client):
    as_user()
    respx.post(f"{URL}/rest/v1/rpc/create_marketplace_order").mock(return_value=Response(400, json={
        "code": "P0001", "message": "Product 3 is unavailable or has insufficient stock"}))
    r = client.post("/orders", headers=AUTH, json={
        "items": [{"product_id": 3, "quantity": 2}], "fulfillment_method": "Pickup",
        "payment_method": "Cash"})
    assert r.status_code == 400
    assert "insufficient stock" in r.json()["detail"]


@respx.mock
def test_cancel_order_calls_database_function(client):
    as_user()
    route = respx.post(f"{URL}/rest/v1/rpc/cancel_order").mock(
        return_value=Response(200, json={"success": True, "order_status": "Cancelled"}))
    r = client.post("/orders/12/cancel", headers=AUTH)
    assert r.status_code == 200
    assert json.loads(route.calls.last.request.content) == {"p_order_id": 12}


def test_schema_delivery_requires_address():
    with pytest.raises(ValidationError):
        OrderCreate(items=[{"product_id": 1, "quantity": 1}], fulfillment_method="Delivery",
                    payment_method="Cash")


def test_schema_rejects_duplicate_products():
    with pytest.raises(ValidationError):
        OrderCreate(items=[{"product_id": 1, "quantity": 1}, {"product_id": 1, "quantity": 2}],
                    fulfillment_method="Pickup", payment_method="Cash")


# ---------------- roles ----------------
@respx.mock
def test_customer_without_verified_seller_profile_cannot_use_seller_routes(client):
    as_user("Customer")
    respx.get(f"{URL}/rest/v1/sellers").mock(return_value=Response(200, json=[]))
    assert client.get("/seller/offers", headers=AUTH).status_code == 403


@respx.mock
def test_admin_with_verified_seller_profile_can_use_seller_routes(client):
    # one account can hold several roles: access follows the verified profile, not users.role
    as_user("Admin")
    respx.get(f"{URL}/rest/v1/sellers").mock(return_value=Response(200, json=[{"seller_id": 3, "user_id": 7}]))
    respx.get(f"{URL}/rest/v1/seller_orders").mock(return_value=Response(200, json=[]))
    assert client.get("/seller/orders", headers=AUTH).status_code == 200


@respx.mock
def test_seller_check_looks_for_verified_profile(client):
    as_user("Customer")
    route = respx.get(f"{URL}/rest/v1/sellers").mock(return_value=Response(200, json=[]))
    client.get("/seller/me", headers=AUTH)
    assert dict(route.calls.last.request.url.params)["verification_status"] == "eq.Verified"


@respx.mock
def test_driver_access_follows_verified_profile(client):
    as_user("Seller")
    respx.get(f"{URL}/rest/v1/delivery_drivers").mock(return_value=Response(200, json=[{"driver_id": 2, "user_id": 7}]))
    respx.get(f"{URL}/rest/v1/deliveries").mock(return_value=Response(200, json=[]))
    assert client.get("/driver/deliveries", headers=AUTH).status_code == 200


@respx.mock
def test_customer_cannot_use_admin_routes(client):
    as_user("Customer")
    assert client.post("/admin/sellers/1/review", headers=AUTH, json={"status": "Verified"}).status_code == 403


@respx.mock
def test_admin_review_calls_database_function(client):
    as_user("Admin")
    route = respx.post(f"{URL}/rest/v1/rpc/admin_review_seller").mock(return_value=Response(204))
    r = client.post("/admin/sellers/4/review", headers=AUTH, json={"status": "Verified"})
    assert r.status_code == 200
    assert json.loads(route.calls.last.request.content) == {"p_seller_id": 4, "p_status": "Verified"}


@respx.mock
def test_database_permission_error_becomes_403(client):
    as_user("Admin")
    respx.post(f"{URL}/rest/v1/rpc/admin_review_seller").mock(return_value=Response(403, json={
        "code": "42501", "message": "not authorized"}))
    assert client.post("/admin/sellers/4/review", headers=AUTH, json={"status": "Verified"}).status_code == 403


# ---------------- seller / driver flows ----------------
@respx.mock
def test_seller_cannot_skip_backwards(client):
    as_user("Seller")
    respx.get(f"{URL}/rest/v1/sellers").mock(return_value=Response(200, json=[{"seller_id": 3}]))
    respx.get(f"{URL}/rest/v1/seller_orders").mock(
        return_value=Response(200, json=[{"fulfillment_status": "Ready"}]))
    r = client.patch("/seller/orders/9/status", headers=AUTH, json={"status": "Preparing"})
    assert r.status_code == 409


@respx.mock
def test_driver_delivery_flow_is_enforced(client):
    as_user("Driver")
    respx.get(f"{URL}/rest/v1/delivery_drivers").mock(return_value=Response(200, json=[{"driver_id": 2}]))
    respx.get(f"{URL}/rest/v1/deliveries").mock(
        return_value=Response(200, json=[{"delivery_status": "Assigned"}]))
    r = client.patch("/driver/deliveries/5/status", headers=AUTH, json={"status": "Delivered"})
    assert r.status_code == 409


# ---------------- schemas ----------------
def test_offer_schema_rules():
    base = dict(product_name="Bread", category_id=1, location_id=1, original_price=30,
                discounted_price=15, quantity_available=5, expiry_datetime="2099-01-01T10:00:00Z")
    assert OfferCreate(**base).discounted_price == 15
    with pytest.raises(ValidationError):
        OfferCreate(**{**base, "discounted_price": 40})
    with pytest.raises(ValidationError):
        OfferCreate(**{**base, "expiry_datetime": "2001-01-01T10:00:00Z"})
    with pytest.raises(ValidationError):
        OfferCreate(**{**base, "pickup_deadline": "2100-01-01T10:00:00Z"})


# ---------------- account: profile, email, password ----------------
@respx.mock
def test_update_profile(client):
    as_user()
    route = respx.patch(f"{URL}/rest/v1/users").mock(return_value=Response(200, json=[{"user_id": 7}]))
    r = client.patch("/auth/me", headers=AUTH, json={"full_name": "New Name", "phone": "01012345678"})
    assert r.status_code == 200 and r.json()["full_name"] == "New Name"
    assert json.loads(route.calls.last.request.content) == {"full_name": "New Name", "phone": "01012345678"}
    assert dict(route.calls.last.request.url.params)["user_id"] == "eq.7"


@respx.mock
def test_update_profile_rejects_bad_phone_and_empty_body(client):
    as_user()
    assert client.patch("/auth/me", headers=AUTH, json={"phone": "abc"}).status_code == 422
    assert client.patch("/auth/me", headers=AUTH, json={}).status_code == 422


@respx.mock
def test_change_email_sends_request_to_auth(client):
    as_user()
    route = respx.put(f"{URL}/auth/v1/user").mock(return_value=Response(200, json={"id": "auth-1"}))
    r = client.post("/auth/email", headers=AUTH, json={"email": "new@example.com"})
    assert r.status_code == 200 and r.json()["pending_email"] == "new@example.com"
    assert json.loads(route.calls.last.request.content) == {"email": "new@example.com"}
    assert client.post("/auth/email", headers=AUTH, json={"email": "T@Example.com"}).status_code == 422  # same as current


@respx.mock
def test_change_password_verifies_current_password_first(client):
    as_user()
    token = respx.post(f"{URL}/auth/v1/token").mock(return_value=Response(400, json={
        "error_code": "invalid_credentials", "msg": "Invalid login credentials"}))
    put = respx.put(f"{URL}/auth/v1/user").mock(return_value=Response(200, json={}))
    body = {"current_password": "oldpass123", "new_password": "newpass1234"}
    assert client.post("/auth/password", headers=AUTH, json=body).status_code == 401
    assert not put.called

    token.mock(return_value=Response(200, json={"access_token": "a", "user": {"id": "auth-1"}}))
    r = client.post("/auth/password", headers=AUTH, json=body)
    assert r.status_code == 200
    assert json.loads(put.calls.last.request.content) == {"password": "newpass1234"}
    sent = json.loads(token.calls.last.request.content)
    assert sent == {"email": "t@example.com", "password": "oldpass123"}


def test_password_schema_rules():
    from app.schemas import PasswordChange
    with pytest.raises(ValidationError):
        PasswordChange(current_password="oldpass123", new_password="short")
    with pytest.raises(ValidationError):
        PasswordChange(current_password="samepass123", new_password="samepass123")


@respx.mock
def test_update_seller_profile(client):
    as_user("Seller")
    respx.get(f"{URL}/rest/v1/sellers").mock(return_value=Response(200, json=[{"seller_id": 3, "user_id": 7}]))
    route = respx.patch(f"{URL}/rest/v1/sellers").mock(return_value=Response(200, json=[{"seller_id": 3, "business_name": "New"}]))
    r = client.patch("/seller/me", headers=AUTH, json={"business_name": "New"})
    assert r.status_code == 200
    assert dict(route.calls.last.request.url.params)["seller_id"] == "eq.3"


# ---------------- admin: stats and refunds ----------------
@respx.mock
def test_admin_stats(client):
    as_user("Admin")
    route = respx.post(f"{URL}/rest/v1/rpc/admin_impact_stats").mock(
        return_value=Response(200, json={"items_rescued": 146, "money_saved": 5424.66}))
    r = client.get("/admin/stats", headers=AUTH)
    assert r.status_code == 200 and r.json()["items_rescued"] == 146
    assert route.called


@respx.mock
def test_customer_cannot_read_stats(client):
    as_user("Customer")
    assert client.get("/admin/stats", headers=AUTH).status_code == 403


@respx.mock
def test_admin_refunds_list_and_complete(client):
    as_user("Admin")
    lst = respx.get(f"{URL}/rest/v1/refunds").mock(return_value=Response(200, json=[{"refund_id": 9}]))
    done = respx.post(f"{URL}/rest/v1/rpc/admin_complete_refund").mock(return_value=Response(204))
    assert client.get("/admin/refunds", headers=AUTH).json() == [{"refund_id": 9}]
    assert dict(lst.calls.last.request.url.params)["refund_status"] == "eq.Pending"
    r = client.post("/admin/refunds/9/complete", headers=AUTH)
    assert r.status_code == 200 and json.loads(done.calls.last.request.content) == {"p_refund_id": 9}


@respx.mock
def test_refund_already_processed_is_400(client):
    as_user("Admin")
    respx.post(f"{URL}/rest/v1/rpc/admin_complete_refund").mock(return_value=Response(400, json={
        "code": "P0001", "message": "refund not found or already processed"}))
    r = client.post("/admin/refunds/9/complete", headers=AUTH)
    assert r.status_code == 400 and "already processed" in r.json()["detail"]


# ---------------- ML: forecast + smart pricing ----------------
def as_seller_user():
    as_user("Seller")
    respx.get(f"{URL}/rest/v1/sellers").mock(return_value=Response(200, json=[{
        "seller_id": 13, "business_name": "Bakery", "business_type": "Bakery",
        "description": None, "verification_status": "Verified", "user_id": 7}]))


@respx.mock
def test_seller_forecast_groups_by_category(client):
    as_seller_user()
    from datetime import datetime
    from app import ml
    today = datetime.now(ml.CAIRO).date().isoformat()
    route = respx.get(f"{URL}/rest/v1/surplus_forecasts").mock(return_value=Response(200, json=[
        {"category_id": 1, "forecast_date": today, "predicted": 12.0, "low": 3.0, "high": 20.0,
         "model_version": "gbm-poisson-v1", "generated_at": "2026-11-26T08:00:00Z"}]))
    respx.get(f"{URL}/rest/v1/categories").mock(return_value=Response(200, json=[
        {"category_id": 1, "category_name": "Bakery"}]))
    r = client.get("/seller/forecast?days=3", headers=AUTH)
    assert r.status_code == 200
    body = r.json()
    assert body["items"][0]["category_name"] == "Bakery"
    assert body["items"][0]["days"][0]["predicted"] == 12.0
    assert body["model_version"] == "gbm-poisson-v1"
    params = route.calls.last.request.url.params
    assert params["seller_id"] == "eq.13"          # always the caller's own seller id


@respx.mock
def test_seller_forecast_empty_has_message(client):
    as_seller_user()
    respx.get(f"{URL}/rest/v1/surplus_forecasts").mock(return_value=Response(200, json=[]))
    respx.get(f"{URL}/rest/v1/categories").mock(return_value=Response(200, json=[]))
    r = client.get("/seller/forecast", headers=AUTH)
    assert r.status_code == 200 and r.json()["items"] == [] and r.json()["message"]


@respx.mock
def test_recommend_discount_returns_two_modes(client):
    as_seller_user()
    respx.get(f"{URL}/rest/v1/categories").mock(return_value=Response(200, json=[{"category_name": "Bakery"}]))
    from datetime import datetime, timedelta, timezone
    expiry = (datetime.now(timezone.utc) + timedelta(hours=5)).isoformat()
    r = client.post("/seller/offers/recommend-discount", headers=AUTH, json={
        "category_id": 1, "original_price": 28, "quantity": 30, "expiry_datetime": expiry})
    assert r.status_code == 200, r.text
    b = r.json()
    for mode in ("max_revenue", "max_rescue"):
        assert 10 <= b[mode]["discount_percent"] <= 80
        assert 0 <= b[mode]["expected_sell_through"] <= 1
    # rescue mode never asks for a smaller discount than the revenue mode
    assert b["max_rescue"]["discount_percent"] >= b["max_revenue"]["discount_percent"]
    assert any("simulated" in n for n in b["notes"])


def test_arabic_business_type_is_understood_by_the_model():
    """The website stores sellers.business_type in Arabic; the model must still recognise it."""
    from app import ml
    assert ml.normalize_seller_type("مخبز") == "Bakery"
    assert ml.normalize_seller_type(" محل ألبان ") == "Dairy Shop"
    assert ml.normalize_seller_type("Supermarket") == "Supermarket"
    assert ml.normalize_seller_type("أخرى") is None


@respx.mock
def test_recommend_discount_unknown_category_is_404_and_past_expiry_is_422(client):
    as_seller_user()
    respx.get(f"{URL}/rest/v1/categories").mock(return_value=Response(200, json=[]))
    from datetime import datetime, timedelta, timezone
    future = (datetime.now(timezone.utc) + timedelta(hours=5)).isoformat()
    past = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    ok = {"category_id": 99, "original_price": 28, "quantity": 30, "expiry_datetime": future}
    assert client.post("/seller/offers/recommend-discount", headers=AUTH, json=ok).status_code == 404
    assert client.post("/seller/offers/recommend-discount", headers=AUTH,
                       json={**ok, "expiry_datetime": past}).status_code == 422


def test_ml_routes_need_a_token(client):
    assert client.get("/seller/forecast").status_code == 401
