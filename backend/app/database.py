from typing import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from .config import get_settings


class Base(DeclarativeBase):
    pass


def _build_engine():
    settings = get_settings()
    connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}
    return create_engine(settings.database_url, connect_args=connect_args, future=True)


engine = _build_engine()
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _ensure_sqlite_columns() -> None:
    """Safely add newly introduced columns on existing SQLite databases."""
    migrations = [
        ("briefs", "freelancer_id", "VARCHAR(80)"),
        ("requirements", "evidence_source", "VARCHAR(32) NOT NULL DEFAULT 'original_request'"),
        ("evidence_spans", "evidence_source", "VARCHAR(32) NOT NULL DEFAULT 'original_request'"),
        ("client_invitations", "freelancer_id", "VARCHAR(80)"),
        ("client_invitations", "failed_attempts", "INTEGER NOT NULL DEFAULT 0"),
        ("client_invitations", "locked_until", "VARCHAR(64)"),
        ("questionnaire_questions", "questionnaire_id", "VARCHAR(80)"),
    ]
    with engine.begin() as conn:
        for table, column, col_def in migrations:
            rows = conn.execute(text(f"PRAGMA table_info({table})")).fetchall()
            existing_cols = {row[1] for row in rows}
            if rows and column not in existing_cols:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {column} {col_def}"))


def init_db() -> None:
    from . import models  # noqa: F401
    Base.metadata.create_all(bind=engine)
    if engine.dialect.name == "sqlite":
        _ensure_sqlite_columns()
