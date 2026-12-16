"""Goldy Mail AWS candidate. No secrets, live mailbox or provisioning at import."""
import json
import os
import imaplib
import smtplib
import ssl
from email.message import EmailMessage
from email.headerregistry import Address

IMAP_HOST, IMAP_PORT = "imap.qq.com", 993
SMTP_HOST, SMTP_PORT = "smtp.qq.com", 465
TIMEOUT = 10


class QQMailbox:
    """Transport adapter; credentials are caller-supplied from a future server-side vault."""

    def __init__(self, address, authorization_code):
        address = self._address(address)
        if address.rsplit("@", 1)[-1].lower() != "qq.com":
            raise ValueError("Only qq.com is supported in this first candidate")
        if not authorization_code or len(authorization_code) > 256 or any(
            ch in authorization_code for ch in "\r\n\x00"
        ):
            raise ValueError("Invalid authorization code")
        self.address = address
        self._code = authorization_code

    @staticmethod
    def _address(value):
        if not isinstance(value, str) or len(value) > 254 or any(
            ch in value for ch in "\r\n\x00"
        ):
            raise ValueError("Invalid address")
        parsed = Address(addr_spec=value)
        if not parsed.username or not parsed.domain or parsed.addr_spec != value:
            raise ValueError("Invalid address")
        return parsed.addr_spec

    def probe(self):
        """Authenticate and select INBOX read-only; do not modify messages."""
        with imaplib.IMAP4_SSL(
            IMAP_HOST, IMAP_PORT, ssl_context=ssl.create_default_context(), timeout=TIMEOUT
        ) as conn:
            conn.login(self.address, self._code)
            status, data = conn.select("INBOX", readonly=True)
            if status != "OK":
                raise RuntimeError("Unable to select inbox")
            return {"inbox_count": int(data[0])}

    def recent_headers(self, limit=25):
        """Bounded recent sequence range, read-only; UID included for future mapping."""
        limit = int(limit)
        if not 1 <= limit <= 50:
            raise ValueError("Limit must be between 1 and 50")
        with imaplib.IMAP4_SSL(
            IMAP_HOST, IMAP_PORT, ssl_context=ssl.create_default_context(), timeout=TIMEOUT
        ) as conn:
            conn.login(self.address, self._code)
            status, data = conn.select("INBOX", readonly=True)
            if status != "OK":
                raise RuntimeError("Unable to select inbox")
            count = int(data[0])
            if count == 0:
                return []
            start = max(1, count - limit + 1)
            status, rows = conn.fetch(
                f"{start}:{count}",
                "(UID FLAGS BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT DATE MESSAGE-ID)])",
            )
            if status != "OK":
                raise RuntimeError("Unable to read headers")
            from email.parser import BytesHeaderParser
            from email.policy import default
            import re
            result = []
            for row in rows:
                if not isinstance(row, tuple):
                    continue
                uid = re.search(rb"\bUID (\d+)\b", row[0])
                if not uid:
                    continue
                header = BytesHeaderParser(policy=default).parsebytes(row[1])
                result.append({
                    "uid": uid.group(1).decode("ascii"),
                    "from": str(header.get("From", "")),
                    "subject": str(header.get("Subject", "")),
                    "date": str(header.get("Date", "")),
                    "message_id": str(header.get("Message-ID", "")),
                })
            return list(reversed(result))

    def send_plain(self, recipient, subject, body):
        """Single-recipient send; only invoke after explicit user send action."""
        recipient = self._address(recipient)
        if not isinstance(subject, str) or len(subject) > 200 or any(c in subject for c in "\r\n\x00"):
            raise ValueError("Invalid subject")
        if not isinstance(body, str) or len(body.encode("utf-8")) > 262144:
            raise ValueError("Body too large")
        message = EmailMessage()
        message["From"] = self.address
        message["To"] = recipient
        message["Subject"] = subject
        message.set_content(body)
        with smtplib.SMTP_SSL(
            SMTP_HOST, SMTP_PORT, context=ssl.create_default_context(), timeout=TIMEOUT
        ) as conn:
            conn.login(self.address, self._code)
            refused = conn.send_message(message)
            if refused:
                raise RuntimeError("Recipient rejected")
        return {"accepted_by_smtp": True}


def response(status, payload):
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"},
        "body": json.dumps(payload, ensure_ascii=False),
    }


def principal(event):
    """Only for API Gateway HTTP API with a configured JWT authorizer.
    Never accept identity, role or credentials from the request body/headers.
    Lambda direct invocation must be restricted by IAM; no function URL.
    """
    claims = event.get("requestContext", {}).get("authorizer", {}).get("jwt", {}).get("claims", {})
    issuer = os.environ.get("GOLDY_ISSUER", "")
    audience = os.environ.get("GOLDY_AUDIENCE", "")
    if not issuer or not audience or claims.get("iss") != issuer:
        return None
    aud = claims.get("aud")
    if audience not in (aud if isinstance(aud, list) else [aud]):
        return None
    sub = claims.get("sub")
    if not isinstance(sub, str) or not sub:
        return None
    admin_subject = os.environ.get("GOLDY_ADMIN_SUB", "")
    return {"subject": sub, "role": "admin" if admin_subject and sub == admin_subject else "user"}


def handler(event, context):
    route = event.get("routeKey")
    if route == "GET /health":
        return response(200, {"service": "goldy-mail-api", "stage": "candidate", "mailbox_enabled": False})
    if route not in {"GET /v1/me", "GET /v1/providers"}:
        return response(404, {"error": "not_found"})
    who = principal(event)
    if not who:
        return response(401, {"error": "unauthorized"})
    if route == "GET /v1/me":
        return response(200, who)
    return response(200, {"providers": [
        {"id": "qq", "transport": "imap_smtp", "enabled": False},
        {"id": "gmail", "enabled": False},
        {"id": "outlook", "enabled": False},
    ]})
