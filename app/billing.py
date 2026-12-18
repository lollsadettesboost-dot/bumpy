import hashlib, hmac, json, os, secrets, time
import stripe

from . import notify
from .db import db, now

stripe.api_key = os.getenv("STRIPE_SECRET", "")
PRICES = {1: 488, 3: 799, 6: 1449, 12: 2649, 24: 4799, 48: 8999, 100: 17499}
LIFETIME = 6999


def price(slots: int) -> int:
    return PRICES.get(slots) or round(221 * slots)


def slots(user_id: int) -> int:
    with db() as c:
        row = c.execute("SELECT coalesce(sum(slots),0) FROM subscriptions WHERE user_id=? AND status IN ('active','trial')",
                        (user_id,)).fetchone()
        return row[0]


def allow(user_id: int) -> bool:
    with db() as c:
        used = c.execute("SELECT count(*) FROM servers WHERE user_id=?", (user_id,)).fetchone()[0]
    return used < slots(user_id)


def checkout(user_id: int, email: str, count: int, kind: str) -> str:
    session = stripe.checkout.Session.create(
        mode="payment" if kind == "lifetime" else "subscription",
        customer_email=email or None,
        line_items=[{"price_data": {
            "currency": "usd",
            "unit_amount": LIFETIME if kind == "lifetime" else price(count),
            "product_data": {"name": f"Bumpy · {count} slot(s)" + (" lifetime" if kind == "lifetime" else "/month")},
            "recurring": None if kind == "lifetime" else {"interval": "month"},
        }, "quantity": 1}],
        success_url=os.environ["PUBLIC_URL"] + "/billing?paid=1",
        cancel_url=os.environ["PUBLIC_URL"] + "/purchase",
        client_reference_id=str(user_id),
        metadata={"user_id": str(user_id), "slots": str(count), "kind": kind},
    )
    with db() as c:
        c.execute("INSERT INTO subscriptions(user_id,slots,kind,status,provider,provider_ref,amount_cents,created_at) "
                  "VALUES(?,?,?,'pending','stripe',?,?,?)",
                  (user_id, count, kind, session.id, LIFETIME if kind == "lifetime" else price(count), now()))
    return session.url


def verify(payload: bytes, signature: str) -> dict:
    parts = dict(p.split("=", 1) for p in signature.split(",") if "=" in p)
    expected = hmac.new(os.environ["STRIPE_WEBHOOK_SECRET"].encode(),
                        f"{parts.get('t','')}.".encode() + payload, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, parts.get("v1", "")):
        raise ValueError("bad signature")
    if abs(time.time() - int(parts.get("t", 0))) > 300:
        raise ValueError("stale")
    return json.loads(payload)


async def settle_stripe(event: dict) -> None:
    kind = event.get("type", "")
    obj = event.get("data", {}).get("object", {})
    with db() as c:
        row = c.execute("SELECT * FROM subscriptions WHERE provider_ref=?", (obj.get("id"),)).fetchone()
    if not row:
        return
    if kind == "checkout.session.completed":
        with db() as c:
            c.execute("UPDATE subscriptions SET status='active',current_period_end=? WHERE id=?",
                      (now() + (2592000 * 120 if row["kind"] == "lifetime" else 2592000), row["id"]))
            c.execute("INSERT INTO payments(subscription_id,provider,provider_ref,amount_cents,status,created_at,settled_at) "
                      "VALUES(?,?,?,?,'settled',?,?)", (row["id"], "stripe", obj.get("id"), row["amount_cents"], now(), now()))
        await notify.push(row["user_id"], None, "billing", f"Payment received: {row['slots']} slot(s) active.")
    elif kind in ("invoice.payment_failed", "customer.subscription.deleted"):
        with db() as c:
            c.execute("UPDATE subscriptions SET status='expired' WHERE id=?", (row["id"],))
            c.execute("UPDATE servers SET state='paused',last_result='subscription ended' WHERE subscription_id=?", (row["id"],))
        await notify.push(row["user_id"], None, "billing", "Subscription ended. Bumping is paused.")


async def crypto_invoice(user_id: int, count: int, asset: str) -> dict:
    ref = secrets.token_hex(8)
    with db() as c:
        c.execute("INSERT INTO subscriptions(user_id,slots,kind,status,provider,provider_ref,amount_cents,currency,created_at) "
                  "VALUES(?,?,'monthly','pending','crypto',?,?,?,?)",
                  (user_id, count, ref, price(count), asset.lower(), now()))
    return {"reference": ref, "asset": asset, "amount_cents": price(count),
            "address": os.getenv(f"ADDRESS_{asset.upper()}", "")}


async def confirm_crypto(ref: str, txid: str) -> None:
    with db() as c:
        row = c.execute("SELECT * FROM subscriptions WHERE provider_ref=? AND provider='crypto'", (ref,)).fetchone()
        if not row:
            raise LookupError(ref)
        c.execute("UPDATE subscriptions SET status='active',current_period_end=? WHERE id=?", (now() + 2592000, row["id"]))
        c.execute("INSERT INTO payments(subscription_id,provider,provider_ref,amount_cents,status,created_at,settled_at) "
                  "VALUES(?,?,?,?,'settled',?,?)", (row["id"], "crypto", txid, row["amount_cents"], now(), now()))
    await notify.push(row["user_id"], None, "billing", f"Crypto confirmed: {row['slots']} slot(s) active.")


async def join_waitlist(email: str) -> None:
    with db() as c:
        c.execute("INSERT OR IGNORE INTO waitlist(email,created_at) VALUES(?,?)", (email, now()))


async def grant_trial(user_id: int) -> bool:
    with db() as c:
        if c.execute("SELECT 1 FROM subscriptions WHERE user_id=? AND kind='trial'", (user_id,)).fetchone():
            return False
        c.execute("INSERT INTO subscriptions(user_id,slots,kind,status,amount_cents,trial_ends,created_at) "
                  "VALUES(?,1,'trial','trial',0,?,?)", (user_id, now() + 604800, now()))
    return True