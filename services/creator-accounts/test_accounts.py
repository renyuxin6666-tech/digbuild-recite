import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from server import Community, Problem


class Mailbox:
    ready = True

    def __init__(self):
        self.messages = {}

    def send(self, address, code):
        self.messages[address] = code


class AccountsTest(unittest.TestCase):
    def setUp(self):
        self.folder = TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.root = Path(self.folder.name)
        site = self.root / "site"
        (site / "api").mkdir(parents=True)
        (site / "creator-profiles.json").write_text(
            json.dumps(
                {
                    "profiles": [
                        {"id": "a", "works": ["hall"]},
                        {"id": "b", "works": ["villa"]},
                    ]
                }
            )
        )
        (site / "api/discover.json").write_text(
            json.dumps(
                {
                    "works": [
                        {"assetId": s, "card": {"selectedAsset": {"sha256": d * 64}}}
                        for s, d in [("hall", "a"), ("villa", "b")]
                    ]
                }
            )
        )
        self.mail = Mailbox()
        self.app = Community(
            self.root / "accounts.sqlite3", site, "http://localhost", self.mail
        )
        self.app.bind("a", "owner@example.test")
        self.app.bind("b", "other@example.test")

    def login(self, address):
        challenge = self.app.request(address, "127.0.0.1")["challenge"]
        return self.app.verify(challenge, self.mail.messages[address])

    def call(self, session, route, method="GET", data=None, asset=None):
        return self.app.handle(
            method,
            route,
            {"asset": [asset]} if asset else {},
            data or {},
            session,
            "127.0.0.1",
        )[0]

    def test_all_emails_and_server_assigned_ownership(self):
        s = self.login("new@example.org")
        self.assertEqual(self.call(s, "me")["profiles"], [])
        a = self.login("owner@example.test")
        self.assertEqual(self.call(a, "me")["profiles"], ["a"])
        self.assertEqual(self.call(a, "asset", asset="hall")["profile"], "a")
        for token in [s, self.login("other@example.test"), ""]:
            with self.assertRaises(Problem):
                self.call(token, "asset", asset="hall")
        self.call(a, "logout", "POST")
        with self.assertRaises(Problem):
            self.call(a, "me")

    def test_code_single_use_and_attempt_limit(self):
        addr = "owner@example.test"
        c = self.app.request(addr, "loop")["challenge"]
        code = self.mail.messages[addr]
        for _ in range(5):
            with self.assertRaises(Problem):
                self.app.verify(c, "wrong")
        with self.assertRaises(Problem):
            self.app.verify(c, code)
        addr = "second@example.test"
        c = self.app.request(addr, "loop")["challenge"]
        self.app.verify(c, self.mail.messages[addr])
        with self.assertRaises(Problem):
            self.app.verify(c, self.mail.messages[addr])

    def test_delivery_and_rate(self):
        self.mail.ready = False
        with self.assertRaises(Problem):
            self.app.request("any@example.org", "loop")
        self.mail.ready = True
        self.app.request("any@example.org", "loop")
        with self.assertRaises(Problem):
            self.app.request("any@example.org", "loop")

        def failed(*args):
            raise RuntimeError("not delivered")

        self.mail.send = failed
        with self.assertRaises(Problem):
            self.app.request("failure@example.org", "loop")
        with self.app.connection() as c:
            self.assertEqual(
                c.execute(
                    "SELECT count(*) FROM challenges WHERE email=?",
                    ("failure@example.org",),
                ).fetchone()[0],
                0,
            )

    def test_comment_visibility_moderation_and_ownership(self):
        a = self.login("owner@example.test")
        b = self.login("other@example.test")
        c = self.login("new@example.org")
        self.call(
            b,
            "comment",
            "POST",
            {"alias": "Reader", "text": "Useful details"},
            asset="hall",
        )
        public = self.call("", "comments", asset="hall")
        self.assertEqual(public["total"], 1)
        self.assertNotIn("@", json.dumps(public))
        self.assertEqual(self.call("", "comments", asset="villa")["total"], 0)
        removal = {"id": str(public["items"][0]["id"])}
        with self.assertRaises(Problem):
            self.call(c, "remove-comment", "POST", removal)
        self.call(a, "remove-comment", "POST", removal)
        self.assertEqual(self.call("", "comments", asset="hall")["total"], 0)
        with self.assertRaises(Problem):
            self.call("", "comment", "POST", {"alias": "x", "text": "x"}, asset="hall")

    def test_receipts_private_and_asset_scoped(self):
        other = self.login("other@example.test")
        with self.assertRaises(Problem):
            self.call("", "replies")
        with self.assertRaises(Problem):
            self.call(
                other,
                "replies",
                "POST",
                {"note": {"body": {"work": {"asset": "hall", "source": "a" * 64}}}},
            )
        self.assertEqual(self.call(other, "replies")["items"], [])


if __name__ == "__main__":
    unittest.main()
