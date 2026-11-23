from sqlalchemy.orm import Session
from app.catalog.models import CartItem, Order, Product
from app.catalog.service import get_price_cents


def create_order(db: Session, user_id: int):
    items = db.query(CartItem).filter(CartItem.user_id == user_id).all()
    if not items:
        return {"error": "cart is empty"}
    total = sum(
        get_price_cents(db, item.product_id) * item.quantity for item in items
    )
    order = Order(user_id=user_id, total_cents=total, status="pending")
    db.add(order)
    for item in items:
        db.delete(item)
    db.commit()
    return {"order_id": order.id, "total_cents": total}


def list_orders(db: Session, user_id: int):
    return db.query(Order).filter(Order.user_id == user_id).all()
