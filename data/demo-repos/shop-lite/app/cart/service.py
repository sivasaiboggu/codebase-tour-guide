from sqlalchemy.orm import Session
from app.catalog.models import CartItem, Product


def add_to_cart(db: Session, user_id: int, product_id: int, quantity: int):
    product = db.query(Product).filter(Product.id == product_id).first()
    if product is None:
        return {"error": "product not found"}
    if product.stock < quantity:
        return {"error": "not enough stock"}
    item = CartItem(user_id=user_id, product_id=product_id, quantity=quantity)
    db.add(item)
    db.commit()
    return {"added": product_id, "quantity": quantity}


def view_cart(db: Session, user_id: int):
    return db.query(CartItem).filter(CartItem.user_id == user_id).all()
