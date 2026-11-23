from pydantic import BaseModel


class OrderOut(BaseModel):
    id: int
    total_cents: int
    status: str
