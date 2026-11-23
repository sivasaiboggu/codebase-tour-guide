from sqlalchemy.orm import Session
from app.catalog.models import Product


def list_products(db: Session):
    return db.query(Product).order_by(Product.name).all()


def get_price_cents(db: Session, product_id: int) -> int:
    product = db.query(Product).filter(Product.id == product_id).first()
    if product is None:
        raise ValueError("unknown product")
    return product.price_cents
