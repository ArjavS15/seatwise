"""Authentication routes."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.schemas.auth import RegisterRequest, TokenResponse
from app.schemas.user import UserRead
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post(
    "/register",
    status_code=status.HTTP_201_CREATED,
    response_model=TokenResponse,
    summary="Create an account",
    description=(
        "Registers a new account with the USER role and returns an access token. "
        "The role is always assigned by the server; a role in the request body is ignored."
    ),
    responses={409: {"description": "An account with this email already exists."}},
)
def register(payload: RegisterRequest, db: Session = Depends(get_db)) -> TokenResponse:
    result = AuthService(db).register(payload)
    return TokenResponse(
        access_token=result.access_token,
        expires_in=result.expires_in,
        user=UserRead.model_validate(result.user),
    )
