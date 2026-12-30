"""Lightweight concurrency, rate-limiting, caching, and circuit-breaker helpers
for protecting the AgriMitra Gemini proxy under 100+ simultaneous users.
"""

from __future__ import annotations

import asyncio
import hashlib
import time
from collections import OrderedDict, deque
from typing import Any


class SlidingWindowRateLimiter:
    """In-memory per-key sliding-window rate limiter."""

    def __init__(self, max_requests: int, window_seconds: float = 60.0) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = {}
        self._lock = asyncio.Lock()

    async def allow(self, key: str) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds)."""
        now = time.monotonic()
        cutoff = now - self.window_seconds
        async with self._lock:
            bucket = self._buckets.get(key)
            if bucket is None:
                bucket = deque()
                self._buckets[key] = bucket

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self.max_requests:
                retry_after = max(1, int(self.window_seconds - (now - bucket[0])) + 1)
                return False, retry_after

            bucket.append(now)

            # Periodic lightweight cleanup to keep memory bounded
            if len(self._buckets) > 2000:
                stale = [k for k, v in self._buckets.items() if not v or v[-1] <= cutoff]
                for k in stale:
                    del self._buckets[k]

            return True, 0


class TTLCache:
    """Bounded LRU-style TTL cache to deduplicate repeated farmer/judge questions."""

    def __init__(self, max_items: int = 500, ttl_seconds: float = 600.0) -> None:
        self.max_items = max_items
        self.ttl_seconds = ttl_seconds
        self._store: OrderedDict[str, tuple[float, dict[str, Any]]] = OrderedDict()
        self._lock = asyncio.Lock()

    @staticmethod
    def make_key(crop: str | None, diagnosis: str | None, region: str | None, question: str) -> str:
        raw = "|".join(
            [
                (crop or "").strip().lower(),
                (diagnosis or "").strip().lower(),
                (region or "").strip().lower(),
                " ".join(question.strip().lower().split()),
            ]
        )
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()

    async def get(self, key: str) -> dict[str, Any] | None:
        now = time.monotonic()
        async with self._lock:
            item = self._store.get(key)
            if item is None:
                return None
            expires_at, value = item
            if expires_at <= now:
                del self._store[key]
                return None
            self._store.move_to_end(key)
            return dict(value)

    async def set(self, key: str, value: dict[str, Any]) -> None:
        expires_at = time.monotonic() + self.ttl_seconds
        async with self._lock:
            self._store[key] = (expires_at, dict(value))
            self._store.move_to_end(key)
            while len(self._store) > self.max_items:
                self._store.popitem(last=False)

    def size(self) -> int:
        return len(self._store)


class CircuitBreaker:
    """Opens after repeated upstream failures so requests fail fast instead of hanging."""

    def __init__(self, failure_threshold: int = 5, reset_timeout: float = 30.0) -> None:
        self.failure_threshold = failure_threshold
        self.reset_timeout = reset_timeout
        self._failures = 0
        self._opened_at: float | None = None
        self._lock = asyncio.Lock()

    async def is_open(self) -> bool:
        async with self._lock:
            if self._opened_at is None:
                return False
            if time.monotonic() - self._opened_at >= self.reset_timeout:
                # Half-open: let the next request probe recovery
                self._opened_at = None
                self._failures = 0
                return False
            return True

    async def record_success(self) -> None:
        async with self._lock:
            self._failures = 0
            self._opened_at = None

    async def record_failure(self) -> None:
        async with self._lock:
            self._failures += 1
            if self._failures >= self.failure_threshold:
                self._opened_at = time.monotonic()

    def status(self) -> dict[str, Any]:
        is_open = (
            self._opened_at is not None
            and (time.monotonic() - self._opened_at) < self.reset_timeout
        )
        return {
            "open": is_open,
            "consecutiveFailures": self._failures,
        }


class CooldownTracker:
    """Enforces a minimum cooling period between consecutive API key calls."""

    def __init__(self, cooldown_seconds: float) -> None:
        self.cooldown_seconds = cooldown_seconds
        self._last_used: dict[str, float] = {}
        self._lock = asyncio.Lock()

    async def check_and_mark(self, key: str) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds). Marks last_used only when allowed."""
        if self.cooldown_seconds <= 0:
            return True, 0
        now = time.monotonic()
        async with self._lock:
            last = self._last_used.get(key)
            if last is not None:
                remaining = self.cooldown_seconds - (now - last)
                if remaining > 0:
                    return False, max(1, int(remaining) + (1 if remaining % 1 > 0 else 0))
            self._last_used[key] = now

            if len(self._last_used) > 2000:
                cutoff = now - max(self.cooldown_seconds * 4, 60.0)
                stale = [k for k, ts in self._last_used.items() if ts <= cutoff]
                for k in stale:
                    del self._last_used[k]

            return True, 0

