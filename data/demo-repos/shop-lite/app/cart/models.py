from pydantic import BaseModel


class AddItemIn(BaseModel):
    product_id: int
    quantity: int = 1
