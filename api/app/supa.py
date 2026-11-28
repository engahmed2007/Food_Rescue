"""Thin async client for Supabase (PostgREST + Auth).

Every request carries the *caller's* JWT, so Row Level Security in the database
decides what that person may see or change. The API never uses the service key.
"""
from __future__ import annotations

from typing import Any

import httpx
from fastapi import HTTPException

from .config import get_settings

_http: httpx.AsyncClient | None = None


async def start_http() -> None:
    global _http
    _http = httpx.AsyncClient(timeout=httpx.Timeout(15.0))


async def stop_http() -> None:
    global _http
    if _http is not None:
        await _http.aclose()
        _http = None


def _error(resp: httpx.Response) -> HTTPException:
    try:
        body = resp.json()
    except ValueError:
        body = {}
    if not isinstance(body, dict):
        body = {}
    message = (
        body.get("message")
        or body.get("msg")
        or body.get("error_description")
        or body.get("error")
        or "Request failed"
    )
    code = str(body.get("code") or body.get("error_code") or "")
    status = resp.status_code

    if code == "invalid_credentials":
        return HTTPException(401, "Invalid email or password")
    if status == 401 or code.startswith("PGRST30"):
        return HTTPException(401, "Session expired or invalid, please sign in again")
    if code == "42501" or status == 403:
        return HTTPException(403, "You are not allowed to do this")
    if code == "23505":
        return HTTPException(409, "This record already exists")
    if code == "23503":
        return HTTPException(409, "This record is linked to other data and cannot be changed that way")
    if code in {"23514", "23502", "22P02", "22007"}:
        return HTTPException(422, str(message))
    if code == "P0001":  # our own RAISE EXCEPTION messages (checkout, cancel, ...)
        return HTTPException(400, str(message))
    if status >= 500:
        return HTTPException(502, "The database service had a problem")
    return HTTPException(status if 400 <= status < 500 else 400, str(message))


class Supabase:
    """One instance per request, bound to the caller's token (or anonymous)."""

    def __init__(self, token: str | None = None) -> None:
        s = get_settings()
        self.base = s.supabase_url.rstrip("/")
        self.headers = {
            "apikey": s.supabase_anon_key,
            "Authorization": f"Bearer {token or s.supabase_anon_key}",
        }

    async def _send(self, method: str, path: str, *, params=None, json=None, headers=None) -> Any:
        if _http is None:
            raise HTTPException(503, "Service is starting, try again")
        try:
            resp = await _http.request(
                method, f"{self.base}{path}", params=params, json=json,
                headers={**self.headers, **(headers or {})},
            )
        except httpx.HTTPError:
            raise HTTPException(502, "Cannot reach the database service")
        if resp.status_code >= 400:
            raise _error(resp)
        if resp.status_code == 204 or not resp.content:
            return None
        return resp.json()

    # --- PostgREST -------------------------------------------------------
    async def select(self, table: str, params=None) -> list[dict]:
        return await self._send("GET", f"/rest/v1/{table}", params=params)

    async def insert(self, table: str, row: dict | list[dict]) -> list[dict]:
        return await self._send("POST", f"/rest/v1/{table}", json=row,
                                headers={"Prefer": "return=representation"})

    async def update(self, table: str, values: dict, params) -> list[dict]:
        return await self._send("PATCH", f"/rest/v1/{table}", params=params, json=values,
                                headers={"Prefer": "return=representation"})

    async def delete(self, table: str, params) -> list[dict]:
        return await self._send("DELETE", f"/rest/v1/{table}", params=params,
                                headers={"Prefer": "return=representation"})

    async def rpc(self, fn: str, args: dict) -> Any:
        return await self._send("POST", f"/rest/v1/rpc/{fn}", json=args)

    # --- Auth ------------------------------------------------------------
    async def auth(self, path: str, *, method: str = "POST", json=None, params=None) -> Any:
        return await self._send(method, f"/auth/v1{path}", json=json, params=params)
