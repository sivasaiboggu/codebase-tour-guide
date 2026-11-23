from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.auth.deps import get_current_user
from app.orders.service import list_orders
from app.payments.stripe_client import charge

router = APIRouter()


@router.post("/checkout")
def checkout(user=Depends(get_current_user), db: Session = Depends(get_db)):
    orders = list_orders(db, user["id"])
    pending = [o for o in orders if o.status == "pending"]
    if not pending:
        return {"error": "no pending order"}
    total = sum(o.total_cents for o in pending)
    result = charge(total, token="demo")
    for order in pending:
        order.status = "paid"
    db.commit()
    return result
