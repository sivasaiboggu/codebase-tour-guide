import os

# Demo stub: no real charge is ever made. When STRIPE_KEY is set,
# this would call Stripe; without it, checkout always succeeds
# in demo mode so the flow can be walked end to end.
def charge(total_cents: int, token: str):
    if not os.environ.get("STRIPE_KEY"):
        return {"status": "succeeded", "demo": True, "amount_cents": total_cents}
    raise NotImplementedError("live Stripe charging is not wired up in this demo")
