import random
import re
from datetime import timedelta
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from ..models.user import User
from ..config import settings
from ..utils.security import (
    verify_password,
    get_password_hash,
    create_access_token,
    create_refresh_token,
    verify_token,
)
from .totp_service import (
    generate_totp_secret,
    verify_totp,
    get_totp_uri,
    generate_qr_code,
)


# In‑memory stores (use Redis in production)
totp_token_store = {}   # totp_token → employee_id


def _generate_otp() -> str:
    """Generate a 6‑digit OTP – currently not used (kept for reference)."""
    return str(random.randint(100000, 999999))


async def create_user(
    db: AsyncSession,
    employee_id: str,
    name: str,
    email: str,
    phone: str,
    password: str,
) -> User | None:
    """Create a new user pending admin approval. Enforces strong password policy."""
    # --- Password policy validation ---
    if len(password) < 8:
        return None  # too short
    if not re.search(r"[A-Z]", password):
        return None  # missing uppercase
    if not re.search(r"[a-z]", password):
        return None  # missing lowercase
    if not re.search(r"\d", password):
        return None  # missing digit
    if not re.search(r"[!@#$%^&*(),.?\":{}|<>]", password):
        return None  # missing special

    stmt = select(User).where(
        (User.employee_id == employee_id) | (User.email == email)
    )
    result = await db.execute(stmt)
    if result.scalar_one_or_none():
        return None

    totp_secret = generate_totp_secret()

    user = User(
        employee_id=employee_id,
        name=name,
        email=email,
        phone=phone,

        hashed_password=get_password_hash(password),
        totp_secret=totp_secret,
        totp_enabled=False,
        is_approved=False,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


async def authenticate_user(
    db: AsyncSession, employee_id: str, password: str
) -> dict | None:
    """Validate credentials and return TOTP token or setup token."""
    stmt = select(User).where(User.employee_id == employee_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user or user.is_locked:
        return None

    if not verify_password(password, user.hashed_password):
        user.failed_attempts += 1
        if user.failed_attempts >= 5:
            user.is_locked = True
        await db.commit()
        return {
            "error": "invalid_credentials",
            "attempts_remaining": max(0, 5 - user.failed_attempts),
        }

    if not user.is_approved:
        return {"error": "not_approved"}

    # Reset failed attempts on success
    user.failed_attempts = 0
    await db.commit()

    if user.totp_enabled:
        # TOTP already enabled → go directly to TOTP verification
        totp_token = create_access_token(
            {"sub": user.employee_id, "purpose": "totp"},
            expires_delta=timedelta(minutes=5),
        )
        totp_token_store[totp_token] = user.employee_id
        return {
            "requires_totp": True,
            "totp_token": totp_token,
        }
    else:
        # TOTP not yet set up → return QR code for setup
        if not user.totp_secret:
            user.totp_secret = generate_totp_secret()
            await db.commit()
        setup_token = create_access_token(
            {"sub": user.employee_id, "purpose": "totp_setup"},
            expires_delta=timedelta(minutes=10),
        )
        uri = get_totp_uri(user.email, user.totp_secret)
        qr = generate_qr_code(uri)
        return {
            "requires_totp_setup": True,
            "setup_token": setup_token,
            "qr_code": qr,
            "manual_key": user.totp_secret,
        }


async def verify_email_otp(temp_token: str, otp: str) -> dict | None:
    """(Not used now – will be used when email OTP is re‑enabled)."""
    return None  # Placeholder


async def verify_totp_setup(
    db: AsyncSession, setup_token: str, totp_code: str
) -> dict | None:
    """Complete TOTP setup after scanning QR code."""
    payload = verify_token(setup_token)
    if not payload or payload.get("purpose") != "totp_setup":
        return None
    employee_id = payload["sub"]

    stmt = select(User).where(User.employee_id == employee_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()
    if not user or not user.totp_secret:
        return None

    if not verify_totp(user.totp_secret, totp_code):
        return None

    # Enable TOTP
    user.totp_enabled = True
    await db.commit()

    # Issue final tokens
    access_token = create_access_token({"sub": user.employee_id})
    refresh_token = create_refresh_token({"sub": user.employee_id})
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "user": {
            "id": user.employee_id,
            "name": user.name,
            "email": user.email,
            "role": user.role,
            "phone": user.phone or "",
            "profile_photo": user.profile_photo,
        },
    }


async def verify_totp_login(
    db: AsyncSession, totp_token: str, totp_code: str
) -> dict | None:
    """Verify the TOTP code from Microsoft Authenticator and issue JWT."""
    employee_id = totp_token_store.pop(totp_token, None)
    if not employee_id:
        return None

    stmt = select(User).where(User.employee_id == employee_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()

    if not user or not user.totp_secret:
        return None

    if not verify_totp(user.totp_secret, totp_code):
        return None

    # Mark TOTP as enabled on first successful verification
    if not user.totp_enabled:
        user.totp_enabled = True
        await db.commit()

    # Issue final tokens
    access_token = create_access_token({"sub": user.employee_id})
    refresh_token = create_refresh_token({"sub": user.employee_id})

    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "user": {
            "id": user.employee_id,
            "name": user.name,
            "email": user.email,
            "role": user.role,
            "phone": user.phone or "",
            "profile_photo": user.profile_photo,
        },
    }
# In‑memory store for reset tokens (use Redis in production)
reset_token_store = {}


async def initiate_password_reset(db: AsyncSession, employee_id: str) -> dict | None:
    """Create a short‑lived reset token after verifying the employee exists."""
    stmt = select(User).where(User.employee_id == employee_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()
    if not user or not user.is_approved or not user.totp_enabled:
        return None   # silently fail – don't reveal which condition failed

    reset_token = create_access_token(
        {"sub": user.employee_id, "purpose": "password_reset"},
        expires_delta=timedelta(minutes=10),
    )
    reset_token_store[reset_token] = user.employee_id
    return {"reset_token": reset_token}


async def complete_password_reset(
    db: AsyncSession, reset_token: str, totp: str, new_password: str
) -> bool:
    """Verify TOTP and update the password, enforcing strong password policy."""
    # --- Password policy validation ---
    if len(new_password) < 8:
        return False
    if not re.search(r"[A-Z]", new_password):
        return False
    if not re.search(r"[a-z]", new_password):
        return False
    if not re.search(r"\d", new_password):
        return False
    if not re.search(r"[!@#$%^&*(),.?\":{}|<>]", new_password):
        return False

    payload = verify_token(reset_token)
    if not payload or payload.get("purpose") != "password_reset":
        return False
    employee_id = payload["sub"]

    stored_id = reset_token_store.pop(reset_token, None)
    if stored_id != employee_id:
        return False

    stmt = select(User).where(User.employee_id == employee_id)
    result = await db.execute(stmt)
    user = result.scalar_one_or_none()
    if not user or not user.totp_secret:
        return False

    if not verify_totp(user.totp_secret, totp):
        return False

    user.hashed_password = get_password_hash(new_password)
    await db.commit()
    return True


async def update_last_login(db, employee_id):
    """Record the current UTC time as the user's last login."""
    result = await db.execute(select(User).where(User.employee_id == employee_id))
    user = result.scalar_one_or_none()
    if user:
        user.last_login = datetime.now(timezone.utc)
        db.add(user)
        await db.commit()
