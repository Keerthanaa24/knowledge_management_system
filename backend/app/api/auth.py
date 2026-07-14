from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from ..database import get_db
from ..schemas import auth as schemas
from ..services import auth_service
from ..schemas.auth import TOTPSetupRequest, RefreshRequest
from ..models.user import User
from ..utils.security import (
    create_access_token,
    create_refresh_token,
    verify_token,
    verify_password,
    get_password_hash,
    get_current_user,
)

router = APIRouter()


@router.post("/verify-totp-setup", response_model=schemas.TokenResponse)
async def verify_totp_setup(data: TOTPSetupRequest, db: AsyncSession = Depends(get_db)):
    """Complete TOTP setup after scanning QR code."""
    result = await auth_service.verify_totp_setup(db, data.setup_token, data.totp)
    if not result:
        raise HTTPException(
            status_code=400, detail="Invalid TOTP code or expired setup token")
    return result


@router.post("/signup", status_code=status.HTTP_201_CREATED)
async def signup(data: schemas.SignupRequest, db: AsyncSession = Depends(get_db)):
    user = await auth_service.create_user(
        db, data.employee_id, data.name, data.email, data.phone, data.password
    )
    if not user:
        raise HTTPException(
            status_code=409, detail="Employee ID or email already exists")
    return {"message": "Signup submitted for admin approval"}


@router.post("/login")
async def login(data: schemas.LoginRequest, db: AsyncSession = Depends(get_db)):
    result = await auth_service.authenticate_user(db, data.employee_id, data.password)
    if not result:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if "error" in result:
        if result["error"] == "not_approved":
            raise HTTPException(
                status_code=403, detail="Account pending admin approval")
        raise HTTPException(
            status_code=401,
            detail=f"Invalid credentials. {result.get('attempts_remaining', 0)} attempts remaining."
        )
    # Record the login time (credentials are valid at this point)
    await auth_service.update_last_login(db, data.employee_id)
    return result   # { requires_otp: true, temp_token: "..." }


@router.post("/verify-otp")
async def verify_email_otp(data: schemas.OTPRequest):
    """Dummy email OTP – accepts any 6‑digit code, returns totp_token."""
    result = await auth_service.verify_email_otp(data.temp_token, data.otp)
    if not result:
        raise HTTPException(status_code=400, detail="Invalid or expired token")
    return result   # { requires_totp: true, totp_token: "..." }


@router.post("/verify-sms-otp")
async def verify_totp(data: schemas.TOTPRequest, db: AsyncSession = Depends(get_db)):
    """Real TOTP verification via Microsoft Authenticator."""
    tokens = await auth_service.verify_totp_login(db, data.totp_token, data.totp)
    if not tokens:
        raise HTTPException(
            status_code=400, detail="Invalid or expired TOTP code")
    return tokens   # { access_token, refresh_token, user }


@router.post("/forgot-password")
async def forgot_password(data: schemas.ForgotPasswordRequest, db: AsyncSession = Depends(get_db)):
    """Step 1: Return a reset token after verifying employee ID exists."""
    result = await auth_service.initiate_password_reset(db, data.employee_id)
    if not result:
        # Always return success to prevent user enumeration
        return {"message": "If the account exists, proceed with TOTP verification."}
    return result  # { reset_token: "..." }


@router.post("/reset-password")
async def reset_password(data: schemas.ResetPasswordRequest, db: AsyncSession = Depends(get_db)):
    """Step 2: Verify TOTP and set new password."""
    result = await auth_service.complete_password_reset(
        db, data.reset_token, data.totp, data.new_password
    )
    if not result:
        raise HTTPException(
            status_code=400, detail="Invalid TOTP or reset token expired")
    return {"message": "Password reset successful. Please log in with your new password."}


# ── Refresh endpoint ──
@router.post("/refresh")
async def refresh_token(data: RefreshRequest, db: AsyncSession = Depends(get_db)):
    """Exchange a valid refresh token for a new access token (and optional new refresh token)."""
    payload = verify_token(data.refresh_token)
    if not payload or payload.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    employee_id = payload.get("sub")
    if not employee_id:
        raise HTTPException(status_code=401, detail="Invalid refresh token")

    # Optional: check user still exists and is not locked
    result = await db.execute(select(User).where(User.employee_id == employee_id))
    user = result.scalar_one_or_none()
    if not user or user.is_locked:
        raise HTTPException(status_code=401, detail="User not found or locked")

    new_access = create_access_token({"sub": employee_id})
    new_refresh = create_refresh_token(
        {"sub": employee_id})  # rotate refresh token
    return {
        "access_token": new_access,
        "refresh_token": new_refresh,
        "token_type": "bearer",
    }


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str


@router.post("/change-password")
async def change_password(
    data: ChangePasswordRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Allow logged‑in user to change their password."""
    # Verify current password
    if not verify_password(data.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=400, detail="Current password is incorrect")

    # Enforce strong password policy (same as signup)
    import re
    if len(data.new_password) < 8:
        raise HTTPException(
            status_code=400, detail="Password must be at least 8 characters")
    if not re.search(r"[A-Z]", data.new_password):
        raise HTTPException(
            status_code=400, detail="Password needs an uppercase letter")
    if not re.search(r"[a-z]", data.new_password):
        raise HTTPException(
            status_code=400, detail="Password needs a lowercase letter")
    if not re.search(r"\d", data.new_password):
        raise HTTPException(status_code=400, detail="Password needs a digit")
    if not re.search(r"[!@#$%^&*(),.?\":{}|<>]", data.new_password):
        raise HTTPException(
            status_code=400, detail="Password needs a special character")

    current_user.hashed_password = get_password_hash(data.new_password)
    await db.commit()
    return {"message": "Password updated successfully"}
