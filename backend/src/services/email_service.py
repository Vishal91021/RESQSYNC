from email.message import EmailMessage
import smtplib
import ssl
from flask import current_app
from src.services.login_rate_limiter import mask_identifier


def send_reset_otp_email(*, to_email: str, otp_code: str, expires_minutes: int = 5) -> bool:
    """Send a password reset 6-digit OTP email via configured SMTP credentials."""
    host = (current_app.config.get("SMTP_HOST") or "").strip()
    port = int(current_app.config.get("SMTP_PORT") or 587)
    sender_email = (current_app.config.get("SMTP_EMAIL") or "").strip()
    sender_password = current_app.config.get("SMTP_PASSWORD") or ""
    from_name = (current_app.config.get("SMTP_FROM_NAME") or "RESQSYNC").strip()

    if not host or not sender_email or not sender_password:
        current_app.logger.warning(
            "SMTP credentials not configured; skipped sending password reset OTP to %s.",
            mask_identifier(to_email),
        )
        return False

    msg = EmailMessage()
    msg["Subject"] = "RESQSYNC Password Reset Verification Code"
    msg["From"] = f"{from_name} <{sender_email}>"
    msg["To"] = to_email
    msg.set_content(
        "\n".join(
            [
                "RESQSYNC Password Reset Request",
                "",
                f"Your 6-digit verification code is: {otp_code}",
                "",
                f"This code expires in {expires_minutes} minutes and can only be used once.",
                "If you did not request a password reset, you can safely ignore this email.",
            ]
        )
    )

    context = ssl.create_default_context()
    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, context=context, timeout=10) as server:
                server.login(sender_email, sender_password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=10) as server:
                server.ehlo()
                server.starttls(context=context)
                server.ehlo()
                server.login(sender_email, sender_password)
                server.send_message(msg)
        current_app.logger.info(
            "Dispatched password reset OTP email to %s.",
            mask_identifier(to_email),
        )
        return True
    except smtplib.SMTPAuthenticationError as exc:
        current_app.logger.error(
            "SMTP authentication failed (code=%s) while sending password reset OTP to %s.",
            getattr(exc, "smtp_code", "unknown"),
            mask_identifier(to_email),
        )
        return False
    except smtplib.SMTPException as exc:
        current_app.logger.error(
            "SMTP transport error (%s) while sending password reset OTP to %s.",
            exc.__class__.__name__,
            mask_identifier(to_email),
        )
        return False
    except OSError as exc:
        current_app.logger.error(
            "Network error (%s) connecting to SMTP server while sending password reset OTP to %s.",
            exc.__class__.__name__,
            mask_identifier(to_email),
        )
        return False
