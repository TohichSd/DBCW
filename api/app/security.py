from passlib.context import CryptContext
from .config import settings
import base64, json, hmac, hashlib, time

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

def hash_password(raw: str) -> str:
    return pwd_context.hash(raw)

def verify_password(raw: str, hashed: str) -> bool:
    return pwd_context.verify(raw, hashed)

def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")

def _b64url_decode(s: str) -> bytes:
    pad = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode(s + pad)

def jwt_encode(payload: dict, ttl_seconds: int = 3600) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    now = int(time.time())
    payload = dict(payload)
    payload["iat"] = now
    payload["exp"] = now + ttl_seconds
    header_b = _b64url(json.dumps(header, separators=(",",":")).encode("utf-8"))
    payload_b = _b64url(json.dumps(payload, separators=(",",":")).encode("utf-8"))
    msg = f"{header_b}.{payload_b}".encode("ascii")
    sig = hmac.new(settings.jwt_secret.encode("utf-8"), msg, hashlib.sha256).digest()
    return f"{header_b}.{payload_b}.{_b64url(sig)}"

def jwt_decode(token: str) -> dict:
    header_b, payload_b, sig_b = token.split(".")
    msg = f"{header_b}.{payload_b}".encode("ascii")
    sig = _b64url_decode(sig_b)
    expected = hmac.new(settings.jwt_secret.encode("utf-8"), msg, hashlib.sha256).digest()
    if not hmac.compare_digest(sig, expected):
        raise ValueError("bad signature")
    payload = json.loads(_b64url_decode(payload_b).decode("utf-8"))
    if int(time.time()) > int(payload.get("exp", 0)):
        raise ValueError("token expired")
    return payload
