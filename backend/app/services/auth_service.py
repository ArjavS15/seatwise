"""Authentication service: the rules behind registration and login.

Routes stay thin: they validate input, call this service and serialise the result.
"""

from dataclasses import dataclass

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.errors import EmailAlreadyRegistered
from app.core.security import create_access_token, hash_password
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.schemas.auth import RegisterRequest


@dataclass(frozen=True)
class AuthResult:
    """A user together with a freshly issued access token."""

    user: User
    access_token: str
    expires_in: int


class AuthService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)

    def register(self, payload: RegisterRequest) -> AuthResult:
        """Create a USER account and return it with an access token.

        The role is never taken from the request: registration always creates a USER.
        """
        email = str(payload.email)

        if self.users.get_by_email(email) is not None:
            raise EmailAlreadyRegistered()

        user = User(
            full_name=payload.full_name,
            email=email,
            password_hash=hash_password(payload.password),
        )
        self.users.add(user)

        try:
            self.db.commit()
        except IntegrityError as exc:
            # Two simultaneous registrations can both pass the check above; the unique
            # index is the authority and the loser gets the same 409.
            self.db.rollback()
            raise EmailAlreadyRegistered() from exc

        self.db.refresh(user)
        token, expires_in = create_access_token(subject=str(user.id))
        return AuthResult(user=user, access_token=token, expires_in=expires_in)
