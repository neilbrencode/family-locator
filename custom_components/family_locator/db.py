"""Point storage for Family Locator.

Every location is stored by the time the phone recorded it (OwnTracks `tst`),
not by when it arrived, so a phone that was out of signal and uploads its
backlog later fills its trail in the right place.
"""

from __future__ import annotations

import os
import sqlite3
import threading
import time
from typing import Any

FIELDS = (
    "tst", "lat", "lon", "acc", "vel", "alt", "cog", "batt", "bs",
    "conn", "trig", "received", "backfilled",
)


class PointDB:
    """Small SQLite store, used only from executor threads."""

    def __init__(self, path: str) -> None:
        self._path = path
        self._lock = threading.Lock()
        self._conn: sqlite3.Connection | None = None

    def _db(self) -> sqlite3.Connection:
        if self._conn is None:
            os.makedirs(os.path.dirname(self._path), exist_ok=True)
            conn = sqlite3.connect(self._path, check_same_thread=False)
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute(
                """CREATE TABLE IF NOT EXISTS points (
                    member TEXT NOT NULL,
                    tst INTEGER NOT NULL,
                    lat REAL NOT NULL, lon REAL NOT NULL,
                    acc REAL, vel REAL, alt REAL, cog REAL,
                    batt INTEGER, bs INTEGER, conn TEXT, trig TEXT,
                    received INTEGER NOT NULL,
                    backfilled INTEGER NOT NULL DEFAULT 0,
                    PRIMARY KEY (member, tst)
                )"""
            )
            conn.commit()
            self._conn = conn
        return self._conn

    def add(self, member: str, p: dict[str, Any]) -> bool:
        """Insert a point; returns False if it was a duplicate."""
        with self._lock:
            cur = self._db().execute(
                "INSERT OR IGNORE INTO points (member,"
                + ",".join(FIELDS)
                + ") VALUES (?" + ",?" * len(FIELDS) + ")",
                (member, *(p.get(f) for f in FIELDS)),
            )
            self._db().commit()
            return cur.rowcount > 0

    def track(self, member: str, start: int, end: int, limit: int = 20000) -> list[list]:
        with self._lock:
            rows = self._db().execute(
                "SELECT " + ",".join(FIELDS) + " FROM points WHERE member=? AND tst BETWEEN ? AND ?"
                " ORDER BY tst LIMIT ?",
                (member, start, end, limit),
            ).fetchall()
        return [list(r) for r in rows]

    def driving_points(self, member: str, start: int, end: int) -> list[dict[str, Any]]:
        """Just what driving.py needs, for the driving report (weeks of points, kept lean)."""
        with self._lock:
            rows = self._db().execute(
                "SELECT tst,lat,lon,acc,vel FROM points WHERE member=? AND tst BETWEEN ? AND ? ORDER BY tst",
                (member, start, end),
            ).fetchall()
        return [{"tst": r[0], "lat": r[1], "lon": r[2], "acc": r[3], "vel": r[4]} for r in rows]

    def latest(self, member: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._db().execute(
                "SELECT " + ",".join(FIELDS) + " FROM points WHERE member=? ORDER BY tst DESC LIMIT 1",
                (member,),
            ).fetchone()
        return dict(zip(FIELDS, row)) if row else None

    def recent(self, member: str, seconds: int) -> list[dict[str, Any]]:
        since = int(time.time()) - seconds
        with self._lock:
            rows = self._db().execute(
                "SELECT " + ",".join(FIELDS) + " FROM points WHERE member=? AND tst>=? ORDER BY tst",
                (member, since),
            ).fetchall()
        return [dict(zip(FIELDS, r)) for r in rows]

    def member_ids(self) -> set[str]:
        """Every member id that still has stored history."""
        with self._lock:
            rows = self._db().execute("SELECT DISTINCT member FROM points").fetchall()
        return {r[0] for r in rows}

    def delete_member(self, member: str) -> None:
        with self._lock:
            self._db().execute("DELETE FROM points WHERE member=?", (member,))
            self._db().commit()

    def prune(self, days: int) -> int:
        cutoff = int(time.time()) - days * 86400
        with self._lock:
            cur = self._db().execute("DELETE FROM points WHERE tst<?", (cutoff,))
            self._db().commit()
            return cur.rowcount

    def close(self) -> None:
        with self._lock:
            if self._conn is not None:
                self._conn.close()
                self._conn = None
