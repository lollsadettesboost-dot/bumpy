from .db import db, now, read_counter


def snapshot() -> str:
    with db() as c:
        running = c.execute("SELECT count(*) FROM servers WHERE state='running'").fetchone()[0]
        accounts = c.execute("SELECT count(*) FROM accounts WHERE enabled=1").fetchone()[0]
        ok = c.execute("SELECT count(*) FROM bumps WHERE ok=1 AND ts>?", (now() - 86400,)).fetchone()[0]
        bad = c.execute("SELECT count(*) FROM bumps WHERE ok=0 AND ts>?", (now() - 86400,)).fetchone()[0]
    return "\n".join([
        "# TYPE bumpy_servers gauge", f"bumpy_servers {running}",
        "# TYPE bumpy_accounts gauge", f"bumpy_accounts {accounts}",
        "# TYPE bumpy_confirmed_24h gauge", f"bumpy_confirmed_24h {ok}",
        "# TYPE bumpy_failed_24h gauge", f"bumpy_failed_24h {bad}",
        "# TYPE bumpy_bumps_total counter", f"bumpy_bumps_total {read_counter('bumps_total')}",
    ]) + "\n"