import os

SECRET_KEY = os.environ.get("SECRET_KEY", "dev-only-secret")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30
DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./shop.db")
STRIPE_KEY = os.environ.get("STRIPE_KEY", "")
