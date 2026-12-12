"""Authentication and authorisation dependencies.

The authenticated identity is always resolved from the token and reloaded from the
database. A role supplied by the browser is invisible to these dependencies, and a
deactivated account loses access immediately even if its token has not expired.
"""

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.errors import AccountInactive, Forbidden, InvalidToken, TokenMissing
from app.core.security import decode_access_token
from app.database.session import get_db
from app.models.user import User, UserRole
from app.repositories.user_repository import UserRepository

# auto_error=False so that a missing token raises our own 401 (with the documented
# error code and WWW-Authenticate header) instead of FastAPI's default 403.
bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or not credentials.credentials:
        raise TokenMissing()

    claims = decode_access_token(credentials.credentials)

    user = UserRepository(db).get_by_id(int(claims["sub"]))
    if user is None:
        raise InvalidToken("The token does not identify a valid user.")
    if not user.is_active:
        raise AccountInactive()

    return user


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    """Authorise administrators only. The role comes from the database, never the client."""
    if current_user.role is not UserRole.ADMIN:
        raise Forbidden("Administrator access is required.")
    return current_user
