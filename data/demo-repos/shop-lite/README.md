# Shop Lite

A small shop API: catalogue, cart, orders, and a payments stub.
Built with FastAPI and SQLite. Auth is JWT.

## Setup

```sh
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Docs land at http://localhost:8000/docs.

## API

- `POST /auth/register` and `POST /auth/login` — returns a JWT
- `GET /catalog/products` — list products
- `POST /cart/items` — add to cart (needs a token)
- `POST /orders` — turn a cart into an order (needs a token)
- `POST /payments/checkout` — fake checkout, always succeeds in demo mode
