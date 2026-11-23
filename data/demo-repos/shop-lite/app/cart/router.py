from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.auth.deps import get_current_user
from app.cart.models import AddItemIn
from app.cart.service import add_to_cart, view_cart

router = APIRouter()


@router.post("/items")
def add_item(body: AddItemIn, user=Depends(get_current_user),
             db: Session = Depends(get_db)):
    return add_to_cart(db, user["id"], body.product_id, body.quantity)


@router.get("")
def get_cart(user=Depends(get_current_user), db: Session = Depends(get_db)):
    return view_cart(db, user["id"])
