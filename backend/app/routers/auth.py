"""Authentication routes."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.database.session import get_db
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse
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


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Log in",
    description="Exchanges email and password for an access token.",
    responses={
        401: {"description": "Invalid email or password."},
        403: {"description": "The account is deactivated."},
    },
)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> TokenResponse:
    result = AuthService(db).authenticate(payload)
    return TokenResponse(
        access_token=result.access_token,
        expires_in=result.expires_in,
        user=UserRead.model_validate(result.user),
    )


@router.get(
    "/me",
    response_model=UserRead,
    summary="Get the authenticated user",
    responses={
        401: {"description": "Missing, invalid or expired token."},
        403: {"description": "The account is deactivated."},
    },
)
def me(current_user: User = Depends(get_current_user)) -> User:
    return current_user
