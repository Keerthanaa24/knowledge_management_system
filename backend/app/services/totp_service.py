import pyotp
import qrcode
import io
import base64
from ..config import settings


def generate_totp_secret() -> str:
    """Generate a random secret for TOTP setup"""
    return pyotp.random_base32()


def get_totp_uri(user_email: str, secret: str) -> str:
    """Generate the otpauth URI that the authenticator app scans"""
    totp = pyotp.TOTP(secret)
    return totp.provisioning_uri(
        name=user_email,
        issuer_name=settings.app_name
    )


def generate_qr_code(uri: str) -> str:
    """Generate QR code as base64 string"""
    qr = qrcode.QRCode(version=1, box_size=10, border=5)
    qr.add_data(uri)
    qr.make(fit=True)
    img = qr.make_image(fill_color="black", back_color="white")

    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    return base64.b64encode(buffer.getvalue()).decode()


def verify_totp(secret: str, code: str) -> bool:
    if not secret:
        return False
    totp = pyotp.TOTP(secret)
    # Allow the previous, current, and next 30‑second windows
    return totp.verify(code, valid_window=1)
