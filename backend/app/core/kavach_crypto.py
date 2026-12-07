from __future__ import annotations

import base64
import hashlib
import os

try:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    _HAS_CRYPTO = True
except Exception:
    _HAS_CRYPTO = False


def _get_key() -> bytes:
    secret = (
        os.getenv("KAVACH_ENCRYPTION_KEY")
        or os.getenv("JWT_SECRET")
        or os.getenv("SECRET_KEY")
        or "locate-u-kavach-dev-fallback-key"
    )
    return hashlib.sha256(secret.encode("utf-8")).digest()


def encrypt_field(plaintext: str | None) -> str | None:
    if plaintext is None or plaintext == "":
        return plaintext
    if not _HAS_CRYPTO:
        return plaintext
    nonce = os.urandom(12)
    ct = AESGCM(_get_key()).encrypt(nonce, plaintext.encode("utf-8"), None)
    return "kv1:" + base64.urlsafe_b64encode(nonce + ct).decode("ascii")


def decrypt_field(ciphertext: str | None) -> str | None:
    if not ciphertext or not ciphertext.startswith("kv1:") or not _HAS_CRYPTO:
        return ciphertext
    try:
        raw = base64.urlsafe_b64decode(ciphertext[4:].encode("ascii"))
        nonce, ct = raw[:12], raw[12:]
        return AESGCM(_get_key()).decrypt(nonce, ct, None).decode("utf-8")
    except Exception:
        return ""
