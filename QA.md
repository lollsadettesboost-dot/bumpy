# QA

Run with `.venv/bin/python -m unittest -v`.

## Covered

- Registration, login, throttle and session handling
- `/healthz` reporting `live: true` with a running scheduler
- Slot enforcement returning 402 with no active subscription
- Server creation and listing
- State transitions, including the health precheck before `running`
- Channel change accepted once and refused with 429 within 24 hours
- Response classification: confirmed, cooldown with parsed seconds, captcha, unknown
- Rotation ordering preferring the least-recently-used account
- Pool minimum blocking when no account is healthy

## Not yet covered

- Interaction submission against a mocked gateway
- Confirmation timeout landing as `no reply`
- Account suspension after three consecutive failures
- Health sweep with automatic re-invite
- Stripe webhook settlement and signature rejection
- Trial expiry pausing servers
- Spacing recalculation after a confirmed bump

## Manual smoke

1. `/healthz` → `{"ok": true, "live": true}`
2. Add a valid token → accepted; add a bogus one → 400
3. Set up a test server → reaches `ready`, creates `#bump`, accounts present
4. First bump → `bumps.ok = 1`, `reason = 'confirmed'`
5. Second bump → only after the real cooldown, from a different account
6. Kick an account → health sweep re-invites it
7. `Bump now` during a cooldown → moves to `Cooldown`, no phantom success