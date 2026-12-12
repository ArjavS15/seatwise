"""Authentication request and response schemas."""

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.schemas.user import UserRead

MAX_PASSWORD_LENGTH = 128


def _normalise_email(value: object) -> object:
    """Trim surrounding whitespace and lowercase the address.

    Emails are compared case-insensitively; normalising on the way in means the unique
    constraint, the login lookup and the stored value all agree.
    """
    if isinstance(value, str):
        return value.strip().lower()
    return value


class RegisterRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    full_name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=8, max_length=MAX_PASSWORD_LENGTH)

    _normalise = field_validator("email", mode="before")(_normalise_email)


class LoginRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    email: EmailStr
    # No complexity rule here: any wrong password must fail as invalid credentials (401),
    # not as a validation error (422).
    password: str = Field(max_length=MAX_PASSWORD_LENGTH)

    _normalise = field_validator("email", mode="before")(_normalise_email)


class TokenResponse(BaseModel):
    """Issued on registration and login."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int
    user: UserRead
