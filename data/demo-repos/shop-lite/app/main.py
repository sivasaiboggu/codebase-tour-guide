from fastapi import FastAPI
from app.auth.router import router as auth_router
from app.catalog.router import router as catalog_router
from app.cart.router import router as cart_router
from app.orders.router import router as orders_router
from app.payments.router import router as payments_router
from app.database import create_tables

app = FastAPI(title="Shop Lite")


@app.on_event("startup")
def startup():
    create_tables()


app.include_router(auth_router, prefix="/auth", tags=["auth"])
app.include_router(catalog_router, prefix="/catalog", tags=["catalog"])
app.include_router(cart_router, prefix="/cart", tags=["cart"])
app.include_router(orders_router, prefix="/orders", tags=["orders"])
app.include_router(payments_router, prefix="/payments", tags=["payments"])
