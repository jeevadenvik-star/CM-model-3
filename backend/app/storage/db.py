"""SQLite wrapper. WAL + synchronous=NORMAL survives power cuts without corrupting the db
(at worst the last transaction is lost). Calls are synchronous and tiny, which is fine on
the single event-loop thread; nothing here is ever called from another thread."""
from __future__ import annotations

import logging
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, List, Optional, Sequence

log = logging.getLogger("db")

# Each entry is applied once, in order. NEVER edit a shipped entry - append a new one.
MIGRATIONS: List[str] = [
    """
    CREATE TABLE kv (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at REAL NOT NULL
    );
    CREATE TABLE pins (
        scope TEXT PRIMARY KEY,
        hash TEXT NOT NULL,
        updated_at REAL NOT NULL
    );
    CREATE TABLE prices (
        drink INTEGER PRIMARY KEY,
        rupees INTEGER NOT NULL
    );
    CREATE TABLE orders (
        id TEXT PRIMARY KEY,
        created_at REAL NOT NULL,
        updated_at REAL NOT NULL,
        drink INTEGER NOT NULL,
        mode TEXT NOT NULL,
        strength TEXT,
        price_rupees INTEGER,
        state TEXT NOT NULL,
        paid INTEGER NOT NULL DEFAULT 0,
        qr_id TEXT,
        paid_at REAL,
        dispense_sent_at REAL,
        completed_at REAL,
        refund_needed INTEGER NOT NULL DEFAULT 0,
        reason TEXT,
        note TEXT
    );
    CREATE INDEX idx_orders_created ON orders(created_at DESC);
    CREATE INDEX idx_orders_state ON orders(state);
    CREATE TABLE order_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id TEXT NOT NULL,
        ts REAL NOT NULL,
        from_state TEXT,
        to_state TEXT NOT NULL,
        detail TEXT
    );
    CREATE INDEX idx_events_order ON order_events(order_id);
    """,
]


class Database:
    def __init__(self, path: Path) -> None:
        self.path = path
        self.conn: Optional[sqlite3.Connection] = None

    def open(self) -> None:
        if str(self.path) != ":memory:":
            self.path.parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(str(self.path), isolation_level=None, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("PRAGMA synchronous=NORMAL")
        self.conn.execute("PRAGMA foreign_keys=ON")
        self.conn.execute("PRAGMA busy_timeout=3000")
        self._migrate()

    def close(self) -> None:
        if self.conn is not None:
            self.conn.close()
            self.conn = None

    def _migrate(self) -> None:
        assert self.conn is not None
        version = self.conn.execute("PRAGMA user_version").fetchone()[0]
        for i in range(version, len(MIGRATIONS)):
            log.info("applying db migration %d", i + 1)
            self.conn.execute("BEGIN")
            try:
                for stmt in MIGRATIONS[i].split(";"):
                    if stmt.strip():
                        self.conn.execute(stmt)
                self.conn.execute(f"PRAGMA user_version={i + 1}")
                self.conn.execute("COMMIT")
            except Exception:
                self.conn.execute("ROLLBACK")
                raise

    # ---- helpers -------------------------------------------------------
    def execute(self, sql: str, params: Sequence[Any] = ()) -> sqlite3.Cursor:
        assert self.conn is not None, "database not open"
        return self.conn.execute(sql, params)

    def all(self, sql: str, params: Sequence[Any] = ()) -> List[sqlite3.Row]:
        return self.execute(sql, params).fetchall()

    def one(self, sql: str, params: Sequence[Any] = ()) -> Optional[sqlite3.Row]:
        return self.execute(sql, params).fetchone()

    @contextmanager
    def transaction(self) -> Iterator[None]:
        assert self.conn is not None
        self.conn.execute("BEGIN")
        try:
            yield
            self.conn.execute("COMMIT")
        except Exception:
            self.conn.execute("ROLLBACK")
            raise
