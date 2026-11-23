from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.auth.deps import get_current_user
from app.orders.service import create_order, list_orders

router = APIRouter()


@router.post("")
def place_order(user=Depends(get_current_user), db: Session = Depends(get_db)):
    return create_order(db, user["id"])


@router.get("")
def get_orders(user=Depends(get_current_user), db: Session = Depends(get_db)):
    return list_orders(db, user["id"])
