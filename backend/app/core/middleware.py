"""Security headers, request IDs, latency timing, and proxy-aware per-IP rate limiting."""
from __future__ import annotations

import time
import uuid
from collections import defaultdict, deque

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse, Response


def _client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        first = xff.split(",")[0].strip()
        if first:
            return first
    return request.client.host if request.client else "unknown"


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next) -> Response:
        request_id = request.headers.get("x-request-id") or uuid.uuid4().hex[:16]
        t0 = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0

        h = response.headers
        h.setdefault("X-Content-Type-Options", "nosniff")
        h.setdefault("X-Frame-Options", "DENY")
        h.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        h.setdefault("Permissions-Policy", "geolocation=(self), camera=(self), microphone=(self), payment=(), usb=()")
        h.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        h.setdefault("X-Permitted-Cross-Domain-Policies", "none")

        is_https = (
            request.url.scheme == "https"
            or request.headers.get("x-forwarded-proto", "").lower() == "https"
        )
        if is_https:
            h.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")

        h["X-Request-ID"] = request_id
        h["X-Response-Time"] = f"{elapsed_ms:.1f}ms"
        if request.url.path.startswith("/api/") and "cache-control" not in h:
            h["Cache-Control"] = "no-store"
        return response


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Proxy-aware sliding-window limiter with stricter auth brute-force protection."""

    def __init__(
        self,
        app,
        per_minute: int = 120,
        auth_per_minute: int = 20,
        exempt: tuple[str, ...] = ("/api/v1/health",),
    ):
        super().__init__(app)
        self.per_minute = per_minute
        self.auth_per_minute = auth_per_minute
        self.exempt = exempt
        self.hits: dict[str, deque[float]] = defaultdict(deque)

    async def dispatch(self, request: Request, call_next) -> Response:
        path = request.url.path
        if self.per_minute <= 0 or not path.startswith("/api/") or path in self.exempt:
            return await call_next(request)

        is_auth = path.startswith("/api/v1/auth/")
        limit = self.auth_per_minute if is_auth else self.per_minute
        bucket = f"{'auth' if is_auth else 'api'}:{_client_ip(request)}"

        now = time.monotonic()
        if len(self.hits) > 5000:
            stale = [k for k, dq in self.hits.items() if not dq or now - dq[-1] > 60]
            for k in stale:
                del self.hits[k]

        q = self.hits[bucket]
        while q and now - q[0] > 60:
            q.popleft()
        if len(q) >= limit:
            retry = max(1, int(60 - (now - q[0])))
            return JSONResponse(
                {"error": {"code": "rate_limited", "message": "Too many requests. Please slow down."}},
                status_code=429,
                headers={"Retry-After": str(retry), "X-RateLimit-Remaining": "0"},
            )
        q.append(now)
        response = await call_next(request)
        response.headers.setdefault("X-RateLimit-Remaining", str(max(0, limit - len(q))))
        return response
