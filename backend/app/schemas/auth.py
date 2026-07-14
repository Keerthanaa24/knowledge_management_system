from pydantic import BaseModel, EmailStr


class TOTPSetupRequest(BaseModel):
    setup_token: str
    totp: str


class SignupRequest(BaseModel):
    employee_id: str
    name: str
    email: EmailStr
    phone: str
    password: str


class LoginRequest(BaseModel):
    employee_id: str
    password: str


class OTPRequest(BaseModel):
    temp_token: str
    otp: str


class TOTPRequest(BaseModel):
    totp_token: str
    totp: str    # the 6‑digit code from Microsoft Authenticator


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    user: dict


class ForgotPasswordRequest(BaseModel):
    employee_id: str


class ResetPasswordRequest(BaseModel):
    reset_token: str
    totp: str
    new_password: str


class RefreshRequest(BaseModel):
    refresh_token: str
