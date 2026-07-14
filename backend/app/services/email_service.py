import sib_api_v3_sdk
from sib_api_v3_sdk.rest import ApiException
from ..config import settings


def send_otp_email(to_email: str, otp_code: str) -> bool:
    """Send OTP via Brevo transactional email API"""

    configuration = sib_api_v3_sdk.Configuration()
    configuration.api_key['api-key'] = settings.brevo_api_key

    api_instance = sib_api_v3_sdk.TransactionalEmailsApi(
        sib_api_v3_sdk.ApiClient(configuration)
    )

    sender = {"name": settings.app_name, "email": settings.brevo_sender_email}
    to = [{"email": to_email}]

    html_content = f"""
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #007AFF;">{settings.app_name}</h2>
        <p>Your One-Time Password (OTP) is:</p>
        <h1 style="color: #007AFF; font-size: 36px; letter-spacing: 5px;">{otp_code}</h1>
        <p>This code expires in 5 minutes.</p>
        <p>If you didn't request this, please ignore this email.</p>
    </div>
    """

    send_smtp_email = sib_api_v3_sdk.SendSmtpEmail(
        sender=sender,
        to=to,
        subject=f"Your {settings.app_name} OTP Code",
        html_content=html_content
    )

    try:
        api_instance.send_transac_email(send_smtp_email)
        return True
    except ApiException as e:
        print(f"Brevo email error: {e}")
        return False
