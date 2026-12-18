import asyncio, json, logging, random
import websockets

GATEWAY = "wss://gateway.discord.gg/?v=10&encoding=json"
SESSIONS: dict[int, str] = {}


class Gateway:
    def __init__(self, account_id: int, token: str, on_message):
        self.account_id = account_id
        self.token = token
        self.on_message = on_message
        self.session_id: str | None = None
        self.seq: int | None = None
        self.ws = None
        self.stopped = False
        self.user_id: str | None = None

    async def start(self) -> None:
        backoff = 1.0
        while not self.stopped:
            try:
                await self._run()
                backoff = 1.0
            except asyncio.CancelledError:
                raise
            except Exception as e:
                logging.warning("[gw %s] %s", self.account_id, type(e).__name__)
                SESSIONS.pop(self.account_id, None)
                await asyncio.sleep(backoff + random.random())
                backoff = min(backoff * 2, 60)

    async def _run(self) -> None:
        async with websockets.connect(GATEWAY, max_size=2**24) as ws:
            self.ws = ws
            hello = json.loads(await ws.recv())
            beat = asyncio.create_task(self._heartbeat(ws, hello["d"]["heartbeat_interval"] / 1000))
            try:
                if self.session_id:
                    await ws.send(json.dumps({"op": 6, "d": {"token": self.token, "session_id": self.session_id, "seq": self.seq}}))
                else:
                    await ws.send(json.dumps({"op": 2, "d": {
                        "token": self.token, "capabilities": 125,
                        "properties": {"os": "Windows", "browser": "Chrome", "device": ""},
                        "compress": False}}))
                async for raw in ws:
                    await self._dispatch(json.loads(raw))
            finally:
                beat.cancel()

    async def _heartbeat(self, ws, interval: float) -> None:
        while True:
            await asyncio.sleep(interval * random.uniform(0.9, 1.0))
            try:
                await ws.send(json.dumps({"op": 1, "d": self.seq}))
            except Exception:
                return

    async def _dispatch(self, frame: dict) -> None:
        op = frame.get("op")
        if op == 1:
            if self.ws:
                await self.ws.send(json.dumps({"op": 1, "d": self.seq}))
            return
        if op == 7:
            raise ConnectionError("reconnect")
        if op == 9:
            self.session_id = None
            await asyncio.sleep(2)
            raise ConnectionError("invalid session")
        if op != 0:
            return
        self.seq = frame.get("s")
        event = frame.get("t")
        if event == "READY":
            self.session_id = frame["d"]["session_id"]
            self.user_id = frame["d"]["user"]["id"]
            SESSIONS[self.account_id] = self.session_id
        elif event == "MESSAGE_CREATE":
            await self.on_message(self.account_id, frame["d"])

    async def close(self) -> None:
        self.stopped = True
        if self.ws:
            await self.ws.close()


def session_for(account_id: int) -> str | None:
    return SESSIONS.get(account_id)