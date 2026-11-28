from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import supa
from .config import get_settings
from .routers import addresses, admin, auth, driver, offers, orders, seller


@asynccontextmanager
async def lifespan(_: FastAPI):
    await supa.start_http()
    yield
    await supa.stop_http()


app = FastAPI(
    title="Food Surplus API",
    version="1.0.0",
    description="Backend for the food-surplus marketplace (website + mobile app). "
                "Sign in with /auth/login, then press Authorize and paste the access_token.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

for r in (auth.router, offers.router, addresses.router, orders.router,
          seller.router, driver.router, admin.router):
    app.include_router(r)


@app.get("/health", tags=["System"])
async def health():
    return {"status": "ok"}
