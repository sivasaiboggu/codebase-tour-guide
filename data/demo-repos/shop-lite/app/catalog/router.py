from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.catalog.models import Product
from app.catalog.service import list_products

router = APIRouter()


@router.get("/products")
def get_products(db: Session = Depends(get_db)):
    return list_products(db)


@router.get("/products/{product_id}")
def get_product(product_id: int, db: Session = Depends(get_db)):
    product = db.query(Product).filter(Product.id == product_id).first()
    if product is None:
        return {"error": "product not found"}
    return product
