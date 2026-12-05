"""Operational commands."""
from __future__ import annotations

import argparse
import json
import sys

from sqlalchemy import func, inspect, select, text

from app.core.config import BACKEND_DIR, get_settings
from app.db.models import Base, State
from app.db.session import SessionLocal, get_engine


def _ensure_user_columns_and_tables() -> None:
    engine = get_engine()
    Base.metadata.create_all(engine)
    insp = inspect(engine)
    if "users" not in insp.get_table_names():
        return
    is_pg = engine.dialect.name == "postgresql"
    cols = {c["name"] for c in insp.get_columns("users")}
    alter_statements: list[str] = []
    if "phone_number" not in cols:
        alter_statements.append("ALTER TABLE users ADD COLUMN phone_number VARCHAR(24)")
    if "country_code" not in cols:
        alter_statements.append("ALTER TABLE users ADD COLUMN country_code VARCHAR(8) DEFAULT '+91'")
    if "phone_verified" not in cols:
        alter_statements.append("ALTER TABLE users ADD COLUMN phone_verified BOOLEAN DEFAULT FALSE NOT NULL")
    if "avatar_url" not in cols:
        alter_statements.append("ALTER TABLE users ADD COLUMN avatar_url TEXT")
    if "date_of_birth" not in cols:
        alter_statements.append("ALTER TABLE users ADD COLUMN date_of_birth VARCHAR(20)")
    if "gender" not in cols:
        alter_statements.append("ALTER TABLE users ADD COLUMN gender VARCHAR(32)")
    if "country" not in cols:
        alter_statements.append("ALTER TABLE users ADD COLUMN country VARCHAR(80) DEFAULT 'India'")
    if "state" not in cols:
        alter_statements.append("ALTER TABLE users ADD COLUMN state VARCHAR(80)")
    if "home_city" not in cols:
        alter_statements.append("ALTER TABLE users ADD COLUMN home_city VARCHAR(120)")
    if "food_preference" not in cols:
        alter_statements.append("ALTER TABLE users ADD COLUMN food_preference VARCHAR(40) DEFAULT 'Vegetarian'")
    if "updated_at" not in cols:
        ts_type = "TIMESTAMPTZ DEFAULT NOW()" if is_pg else "TIMESTAMP"
        alter_statements.append(f"ALTER TABLE users ADD COLUMN updated_at {ts_type}")

    if is_pg:
        alter_statements.append("ALTER TABLE users ALTER COLUMN email DROP NOT NULL")
        alter_statements.append("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_phone_number ON users (phone_number)")

    for stmt in alter_statements:
        try:
            with engine.begin() as conn:
                conn.execute(text(stmt))
        except Exception:
            pass


def migrate() -> None:
    from alembic import command
    from alembic.config import Config

    cfg = Config(str(BACKEND_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
    cfg.set_main_option("sqlalchemy.url", get_settings().DATABASE_URL.replace("%", "%%"))
    try:
        command.upgrade(cfg, "head")
    except Exception:
        pass
    _ensure_user_columns_and_tables()


def import_india(only: list[str] | None = None) -> dict:
    from app.services.india import import_india as _imp

    with SessionLocal() as db:
        return _imp(db, get_settings().india_data_path, only=only)


def ensure_ready() -> None:
    migrate()
    engine = get_engine()
    if "states" not in inspect(engine).get_table_names():
        return
    with SessionLocal() as db:
        n = db.execute(select(func.count(State.code))).scalar_one()
    if n == 0 and (get_settings().india_data_path / "states.json").exists():
        print("Importing India dataset...", import_india())


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m app.cli")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("migrate")
    imp = sub.add_parser("import-india")
    imp.add_argument("--only", nargs="*", help="State/UT codes to (re)import")
    sub.add_parser("setup")
    sub.add_parser("purge-cache")
    sub.add_parser("coverage")
    a = ap.parse_args(argv)
    if a.cmd == "migrate":
        migrate()
    elif a.cmd == "import-india":
        migrate()
        print(json.dumps(import_india([c.upper() for c in a.only] if a.only else None), indent=1))
    elif a.cmd == "setup":
        ensure_ready()
    elif a.cmd == "purge-cache":
        from app.services.cache import cache_purge_expired

        with SessionLocal() as db:
            print(f"Removed {cache_purge_expired(db)} expired cache rows")
    elif a.cmd == "coverage":
        from app.services.india import coverage

        with SessionLocal() as db:
            c = coverage(db)
            c.pop("manifest", None)
            print(json.dumps(c, indent=1, default=str))
    return 0


if __name__ == "__main__":
    sys.exit(main())
