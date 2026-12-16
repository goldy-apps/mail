import json
import unittest
from unittest.mock import patch, MagicMock
import app

ENV = {"GOLDY_ISSUER": "https://identity.example.invalid", "GOLDY_AUDIENCE": "goldy", "GOLDY_ADMIN_SUB": "owner-sub"}

def event(route, sub="user-sub", issuer=ENV["GOLDY_ISSUER"], aud="goldy"):
    return {"routeKey": route, "requestContext": {"authorizer": {"jwt": {"claims": {
        "iss": issuer, "aud": aud, "sub": sub, "role": "admin"
    }}}}}

class FrameworkTests(unittest.TestCase):
    def test_health_never_claims_live(self):
        result = app.handler({"routeKey": "GET /health"}, None)
        self.assertEqual(result["statusCode"], 200)
        self.assertFalse(json.loads(result["body"])["mailbox_enabled"])

    @patch.dict("os.environ", ENV, clear=True)
    def test_role_comes_from_verified_subject_not_claimed_role(self):
        user = app.handler(event("GET /v1/me"), None)
        admin = app.handler(event("GET /v1/me", sub="owner-sub"), None)
        self.assertEqual(json.loads(user["body"])["role"], "user")
        self.assertEqual(json.loads(admin["body"])["role"], "admin")

    @patch.dict("os.environ", ENV, clear=True)
    def test_wrong_issuer_audience_and_missing_claims_denied(self):
        for e in [event("GET /v1/me", issuer="wrong"), event("GET /v1/me", aud="wrong"), {"routeKey": "GET /v1/me"}]:
            self.assertEqual(app.handler(e, None)["statusCode"], 401)

    @patch.dict("os.environ", ENV, clear=True)
    def test_providers_disabled_and_send_endpoint_absent(self):
        result = app.handler(event("GET /v1/providers"), None)
        self.assertTrue(all(not p["enabled"] for p in json.loads(result["body"])["providers"]))
        self.assertEqual(app.handler(event("POST /v1/send"), None)["statusCode"], 404)

    def test_invalid_mailbox(self):
        with self.assertRaises(ValueError):
            app.QQMailbox("someone@example.invalid", "test-only")

    @patch("app.imaplib.IMAP4_SSL")
    def test_probe_is_readonly(self, imap):
        conn = imap.return_value.__enter__.return_value
        conn.select.return_value = ("OK", [b"3"])
        result = app.QQMailbox("test@qq.com", "test-only").probe()
        self.assertEqual(result, {"inbox_count": 3})
        conn.select.assert_called_once_with("INBOX", readonly=True)

    @patch("app.smtplib.SMTP_SSL")
    def test_send_uses_own_address(self, smtp):
        conn = smtp.return_value.__enter__.return_value
        conn.send_message.return_value = {}
        mailbox = app.QQMailbox("test@qq.com", "test-only")
        self.assertTrue(mailbox.send_plain("recipient@example.invalid", "Hello", "Test")["accepted_by_smtp"])
        msg = conn.send_message.call_args.args[0]
        self.assertEqual(str(msg["From"]), "test@qq.com")
        self.assertEqual(str(msg["To"]), "recipient@example.invalid")

    @patch("app.smtplib.SMTP_SSL")
    def test_injection_rejected_before_network(self, smtp):
        mailbox = app.QQMailbox("test@qq.com", "test-only")
        with self.assertRaises(ValueError):
            mailbox.send_plain("recipient@example.invalid", "hi\r\nBcc: bad@example.invalid", "Test")
        smtp.assert_not_called()

if __name__ == "__main__":
    unittest.main()
