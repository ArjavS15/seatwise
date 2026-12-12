"""Create or promote the administrator account.

Registration always creates a ``USER``; there is deliberately no API that accepts a role
from the client. The first administrator therefore has to be provisioned out-of-band,
which is what this command does.

Usage (from ``backend/``):

    python -m app.cli.seed_admin
    python -m app.cli.seed_admin --email admin@seatwise.dev --password "..." --full-name "Ops"
"""

import argparse
import sys

from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import hash_password
from app.database.session import SessionLocal
from app.models import User, UserRole


def seed_admin(email: str, password: str, full_name: str) -> str:
    """Ensure an active admin exists for ``email``.

    Returns a short human-readable outcome: ``created``, ``promoted`` or ``unchanged``.
    Safe to run repeatedly.
    """
    normalised_email = email.strip().lower()
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == normalised_email))

        if user is not None:
            changed = False
            if user.role is not UserRole.ADMIN:
                user.role = UserRole.ADMIN
                changed = True
            if not user.is_active:
                user.is_active = True
                changed = True
            if changed:
                db.commit()
                return "promoted"
            return "unchanged"

        db.add(
            User(
                full_name=full_name.strip(),
                email=normalised_email,
                password_hash=hash_password(password),
                role=UserRole.ADMIN,
                is_active=True,
            )
        )
        db.commit()
        return "created"


def main(argv: list[str] | None = None) -> int:
    settings = get_settings()
    parser = argparse.ArgumentParser(description="Seed a Seatwise administrator account.")
    parser.add_argument("--email", default=settings.seed_admin_email)
    parser.add_argument("--password", default=settings.seed_admin_password)
    parser.add_argument("--full-name", default=settings.seed_admin_full_name)
    args = parser.parse_args(argv)

    if not args.password:
        print(
            "SEED_ADMIN_PASSWORD is not set. Pass --password or define it in backend/.env.",
            file=sys.stderr,
        )
        return 1
    if len(args.password) < 8:
        print("The administrator password must be at least 8 characters.", file=sys.stderr)
        return 1

    outcome = seed_admin(args.email, args.password, args.full_name)
    print(f"Admin {args.email}: {outcome}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
