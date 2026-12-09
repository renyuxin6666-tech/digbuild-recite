"""ReCite creator accounts: serve the public export and a same-origin private API."""

import argparse
import base64
import contextlib
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import smtplib
import sqlite3
import ssl
import time
import subprocess
import tempfile
from email.message import EmailMessage
from http.cookies import SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

MOUNT = "/digbuild-recite"
API = MOUNT + "/api/community/"
PUBLIC = "https://renyuxin6666-tech.github.io"
COOKIE = "recite_creator_session"
EMAIL = re.compile(r"[^\s@<>\x00-\x1f\x7f]{1,64}@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+")
DDL = """
CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS owners(profile TEXT PRIMARY KEY, email TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS challenges(id TEXT PRIMARY KEY, email TEXT, digest TEXT, expires INTEGER, attempts INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, person TEXT NOT NULL, expires INTEGER);
CREATE TABLE IF NOT EXISTS throttle(id TEXT, stamp INTEGER);
CREATE INDEX IF NOT EXISTS throttle_window ON throttle(id,stamp);
CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, asset TEXT NOT NULL, person TEXT NOT NULL, alias TEXT NOT NULL, text TEXT NOT NULL, stamp INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS work_comments ON comments(asset,id);
CREATE TABLE IF NOT EXISTS replies(person TEXT NOT NULL, id TEXT NOT NULL, note TEXT NOT NULL, PRIMARY KEY(person,id));
"""


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


class Problem(Exception):
    def __init__(self, status, code):
        self.status, self.code = status, code


def email_value(value):
    if (
        not isinstance(value, str)
        or len(value) > 254
        or not EMAIL.fullmatch(value.strip())
    ):
        raise Problem(400, "email")
    return value.strip().lower()


def field(data, key, limit):
    value = data.get(key)
    if (
        not isinstance(value, str)
        or not 0 < len(value.strip()) <= limit
        or any(ord(c) < 32 and c not in "\n\t" for c in value)
    ):
        raise Problem(400, "input")
    return value.strip()


def verify_note(note):
    """Verify a WebCrypto P-256 receipt with the system OpenSSL executable."""

    def decode(value):
        if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]+", value):
            raise Problem(400, "receipt")
        return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))

    key = decode(note.get("key"))
    sig = decode(note.get("signature"))
    spki = bytes.fromhex("3059301306072a8648ce3d020106082a8648ce3d03010703420004")
    if len(key) != 91 or not key.startswith(spki) or len(sig) != 64:
        raise Problem(400, "receipt")

    def integer(raw):
        raw = raw.lstrip(b"\x00") or b"\x00"
        if raw[0] >= 128:
            raw = b"\x00" + raw
        return bytes([2, len(raw)]) + raw

    pair = integer(sig[:32]) + integer(sig[32:])
    content = json.dumps(
        note["body"],
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
        allow_nan=False,
    ).encode()
    with tempfile.TemporaryDirectory() as tmp:
        pub = Path(tmp) / "key.pem"
        signature = Path(tmp) / "sig.der"
        pub.write_bytes(
            b"-----BEGIN PUBLIC KEY-----\n"
            + base64.b64encode(key)
            + b"\n-----END PUBLIC KEY-----\n"
        )
        signature.write_bytes(bytes([48, len(pair)]) + pair)
        check = subprocess.run(
            [
                "openssl",
                "dgst",
                "-sha256",
                "-verify",
                str(pub),
                "-signature",
                str(signature),
            ],
            input=content,
            capture_output=True,
            timeout=5,
        )
        if check.returncode:
            raise Problem(400, "receipt")


class Mail:
    def __init__(self):
        self.host = os.getenv("RECITE_SMTP_HOST", "")
        self.sender = os.getenv("RECITE_MAIL_FROM", "")
        self.ready = bool(
            self.host and self.sender and os.getenv("RECITE_MAIL_LIVE") == "1"
        )

    def send(self, address, code):
        msg = EmailMessage()
        msg["From"], msg["To"], msg["Subject"] = (
            self.sender,
            address,
            "ReCite · 登录验证码 / Sign-in code",
        )
        msg.set_content(
            f"ReCite\n\n{code}\n\n登录验证码，10 分钟内有效。请勿转发。\nYour sign-in code expires in 10 minutes."
        )
        context = ssl.create_default_context()
        if os.getenv("RECITE_SMTP_TLS", "implicit") == "starttls":
            conn = smtplib.SMTP(
                self.host, int(os.getenv("RECITE_SMTP_PORT", "587")), timeout=12
            )
            try:
                conn.starttls(context=context)
            except Exception:
                conn.close()
                raise
        else:
            conn = smtplib.SMTP_SSL(
                self.host,
                int(os.getenv("RECITE_SMTP_PORT", "465")),
                timeout=12,
                context=context,
            )
        with conn:
            if os.getenv("RECITE_SMTP_USER"):
                conn.login(
                    os.environ["RECITE_SMTP_USER"], os.environ["RECITE_SMTP_PASSWORD"]
                )
            conn.send_message(msg)


class Community:
    def __init__(self, db, site, origin, mailer):
        self.db, self.site, self.origin, self.mail = (
            Path(db),
            Path(site).resolve(),
            origin.rstrip("/"),
            mailer,
        )
        self.profiles = json.loads(
            (self.site / "creator-profiles.json").read_text("utf-8")
        )["profiles"]
        self.works = {asset: p["id"] for p in self.profiles for asset in p["works"]}
        catalog = json.loads((self.site / "api/discover.json").read_text("utf-8"))[
            "works"
        ]
        if len(self.works) != sum(len(p["works"]) for p in self.profiles) or set(
            self.works
        ) != {w["assetId"] for w in catalog}:
            raise ValueError("Invalid asset ownership registry")
        self.sources = {
            w["card"]["selectedAsset"]["sha256"]: w["assetId"] for w in catalog
        }
        self.db.parent.mkdir(parents=True, exist_ok=True)
        if self.db.resolve().is_relative_to(self.site):
            raise ValueError("Account storage must be outside the public export")
        with self.connection() as c:
            c.executescript(DDL)

    @contextlib.contextmanager
    def connection(self):
        c = sqlite3.connect(self.db, timeout=8)
        c.row_factory = sqlite3.Row
        try:
            with c:
                yield c
        finally:
            c.close()

    def bind(self, profile, address):
        if profile not in {p["id"] for p in self.profiles}:
            raise ValueError("Unknown profile")
        with self.connection() as c:
            c.execute(
                "INSERT OR IGNORE INTO owners VALUES(?,?)",
                (profile, email_value(address)),
            )
            if c.execute(
                "SELECT email FROM owners WHERE profile=?", (profile,)
            ).fetchone()[0] != email_value(address):
                raise ValueError("Profile already belongs to another account")

    def rate(self, c, key, limit, window=3600):
        now = int(time.time())
        if (
            c.execute(
                "SELECT count(*) FROM throttle WHERE id=? AND stamp>?",
                (digest(key), now - window),
            ).fetchone()[0]
            >= limit
        ):
            raise Problem(429, "rate")
        c.execute("INSERT INTO throttle VALUES(?,?)", (digest(key), now))

    def request(self, email, ip):
        if not self.mail.ready:
            raise Problem(503, "mail_unavailable")
        address = email_value(email)
        challenge = secrets.token_urlsafe(32)
        code = f"{secrets.randbelow(100000000):08d}"
        now = int(time.time())
        with self.connection() as c:
            c.execute("BEGIN IMMEDIATE")
            c.execute("DELETE FROM throttle WHERE stamp<?", (now - 86400,))
            c.execute("DELETE FROM challenges WHERE expires<=?", (now,))
            c.execute("DELETE FROM sessions WHERE expires<=?", (now,))
            self.rate(c, "otp-address:" + address, 5)
            self.rate(c, "otp-address-minute:" + address, 1, 60)
            self.rate(c, "otp-ip:" + ip, 24)
            c.execute(
                "INSERT INTO challenges VALUES(?,?,?,?,0)",
                (digest(challenge), address, digest(challenge + code), now + 600),
            )
        try:
            self.mail.send(address, code)
        except Exception:
            with self.connection() as c:
                c.execute("DELETE FROM challenges WHERE id=?", (digest(challenge),))
            raise Problem(503, "mail_unavailable") from None
        return {"challenge": challenge}

    def verify(self, challenge, code):
        now = int(time.time())
        with self.connection() as c:
            c.execute("BEGIN IMMEDIATE")
            row = c.execute(
                "SELECT * FROM challenges WHERE id=?", (digest(challenge),)
            ).fetchone()
            if not row or row["expires"] <= now or row["attempts"] >= 5:
                raise Problem(400, "code")
            if not hmac.compare_digest(row["digest"], digest(challenge + code)):
                c.execute(
                    "UPDATE challenges SET attempts=attempts+1 WHERE id=?",
                    (digest(challenge),),
                )
                c.commit()
                raise Problem(400, "code")
            c.execute("DELETE FROM challenges WHERE email=?", (row["email"],))
            c.execute(
                "INSERT OR IGNORE INTO people VALUES(?,?)",
                (secrets.token_urlsafe(16), row["email"]),
            )
            person = c.execute(
                "SELECT id FROM people WHERE email=?", (row["email"],)
            ).fetchone()[0]
            session = secrets.token_urlsafe(32)
            c.execute(
                "INSERT INTO sessions VALUES(?,?,?)",
                (digest(session), person, now + 7 * 86400),
            )
        return session

    def user(self, c, session):
        row = c.execute(
            "SELECT people.* FROM sessions JOIN people ON people.id=sessions.person WHERE sessions.id=? AND expires>?",
            (digest(session), int(time.time())),
        ).fetchone()
        if not row:
            raise Problem(401, "login")
        return row

    def owned(self, c, user):
        return [
            r[0]
            for r in c.execute(
                "SELECT profile FROM owners WHERE email=?", (user["email"],)
            )
        ]

    def handle(self, method, route, query, body, session, ip):
        if route == "status" and method == "GET":
            return {"available": self.mail.ready}, None
        if route == "request" and method == "POST":
            return self.request(body.get("email"), ip), None
        if route == "verify" and method == "POST":
            token = self.verify(field(body, "challenge", 64), field(body, "code", 8))
            return {"ok": True}, token
        with self.connection() as c:
            if route in ("comment", "comments"):
                asset = query.get("asset", [""])[0]
                if asset not in self.works:
                    raise Problem(404, "asset")
                if method == "GET" and route == "comments":
                    before = query.get("before", [""])[0]
                    if before and not re.fullmatch(r"[0-9]{1,17}", before):
                        raise Problem(400, "input")
                    viewer = c.execute(
                        "SELECT person FROM sessions WHERE id=? AND expires>?",
                        (digest(session), int(time.time())),
                    ).fetchone()
                    rows = list(
                        c.execute(
                            """SELECT m.id,m.alias,m.text,m.stamp,
                               p.email=o.email AS isCreator,
                               (p.id=? OR EXISTS(SELECT 1 FROM people v WHERE v.id=? AND v.email=o.email)) AS canRemove
                               FROM comments m JOIN people p ON p.id=m.person LEFT JOIN owners o ON o.profile=?
                               WHERE m.asset=? AND m.id<? ORDER BY m.id DESC LIMIT 31""",
                            (
                                (viewer[0] if viewer else None),
                                (viewer[0] if viewer else None),
                                self.works[asset],
                                asset,
                                int(before) if before else 2**63 - 1,
                            ),
                        )
                    )
                    total = c.execute(
                        "SELECT count(*) FROM comments WHERE asset=?", (asset,)
                    ).fetchone()[0]
                    return {
                        "total": total,
                        "items": [dict(r) for r in rows[:30]],
                        "next": rows[29]["id"] if len(rows) > 30 else None,
                    }, None
            user = self.user(c, session)
            if route == "me" and method == "GET":
                return {"profiles": self.owned(c, user), "email": user["email"]}, None
            if route == "asset" and method == "GET":
                asset = query.get("asset", [""])[0]
                if self.works.get(asset) not in self.owned(c, user):
                    raise Problem(404, "asset")
                return {"asset": asset, "profile": self.works[asset]}, None
            if route == "logout" and method == "POST":
                c.execute("DELETE FROM sessions WHERE id=?", (digest(session),))
                return {"ok": True}, ""
            if route == "comment" and method == "POST":
                alias, text = field(body, "alias", 40), field(body, "text", 1000)
                if "@" in alias:
                    raise Problem(400, "alias")
                c.execute("BEGIN IMMEDIATE")
                self.rate(c, "comment:" + user["id"], 12, 600)
                c.execute(
                    "INSERT INTO comments(asset,person,alias,text,stamp) VALUES(?,?,?,?,?)",
                    (asset, user["id"], alias, text, int(time.time())),
                )
                return {"ok": True}, None
            if route == "remove-comment" and method == "POST":
                row = c.execute(
                    "SELECT asset,person FROM comments WHERE id=?",
                    (int(field(body, "id", 18)),),
                ).fetchone()
                if not row or (
                    row["person"] != user["id"]
                    and self.works[row["asset"]] not in self.owned(c, user)
                ):
                    raise Problem(404, "comment")
                c.execute("DELETE FROM comments WHERE id=?", (body["id"],))
                return {"ok": True}, None
            if route == "replies" and method == "GET":
                return {
                    "items": [
                        json.loads(r[0])
                        for r in c.execute(
                            "SELECT note FROM replies WHERE person=? ORDER BY rowid DESC",
                            (user["id"],),
                        )
                    ]
                }, None
            if route == "replies" and method == "POST":
                note = body.get("note")
                if not isinstance(note, dict) or not isinstance(note.get("body"), dict):
                    raise Problem(400, "input")
                work = note["body"].get("work", {})
                asset = (
                    self.sources.get(work.get("source"))
                    if isinstance(work, dict) and isinstance(work.get("source"), str)
                    else None
                )
                if (
                    not asset
                    or work.get("asset") != asset
                    or self.works.get(asset) not in self.owned(c, user)
                ):
                    raise Problem(403, "owner")
                if not isinstance(note.get("key"), str) or not isinstance(
                    note.get("signature"), str
                ):
                    raise Problem(400, "input")
                verify_note(note)
                # A private receipt is also checked again by the client on display.
                # It never enters the authoritative public citation count.
                key = digest(
                    json.dumps(
                        [note["key"], note["body"]],
                        sort_keys=True,
                        ensure_ascii=False,
                        separators=(",", ":"),
                    )
                )
                c.execute("BEGIN IMMEDIATE")
                self.rate(c, "reply:" + user["id"], 60)
                stored = c.execute(
                    "INSERT OR IGNORE INTO replies VALUES(?,?,?)",
                    (user["id"], key, json.dumps(note, ensure_ascii=False)),
                ).rowcount
                return {"added": bool(stored)}, None
            raise Problem(404, "route")


def handler(app):
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(app.site), **kwargs)

        def setup(self):
            super().setup()
            self.connection.settimeout(20)

        def log_message(self, *args):
            pass

        def list_directory(self, path):
            self.send_error(404)

        def end_headers(self):
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
            )
            super().end_headers()

        def api(self):
            path = urlsplit(self.path)
            route = path.path.removeprefix(API)
            cookie = None
            try:
                body = {}
                if self.command == "POST":
                    if (
                        self.headers.get("Origin") != app.origin
                        or self.headers.get_content_type() != "application/json"
                    ):
                        raise Problem(403, "origin")
                    size = int(self.headers.get("Content-Length", "0"))
                    if not 0 < size <= 40000:
                        raise Problem(413, "size")
                    body = json.loads(self.rfile.read(size))
                    if not isinstance(body, dict):
                        raise Problem(400, "input")
                jar = SimpleCookie()
                jar.load(self.headers.get("Cookie", ""))
                session = jar[COOKIE].value if COOKIE in jar else ""
                # The service binds only to loopback. Its nginx location overwrites X-Real-IP.
                ip = self.headers.get("X-Real-IP", self.client_address[0])
                obj, cookie = app.handle(
                    self.command, route, parse_qs(path.query), body, session, ip
                )
                status = 200
            except Problem as e:
                status, obj = e.status, {"error": e.code}
            except (ValueError, TypeError):
                status, obj = 400, {"error": "input"}
            except Exception:
                status, obj = 500, {"error": "unavailable"}
            raw = json.dumps(obj, ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            if (
                self.command == "GET"
                and route in ("comments", "status")
                and self.headers.get("Origin") == PUBLIC
            ):
                self.send_header("Access-Control-Allow-Origin", PUBLIC)
                self.send_header("Vary", "Origin")
            if cookie is not None:
                secure = "; Secure" if app.origin.startswith("https://") else ""
                self.send_header(
                    "Set-Cookie",
                    f"{COOKIE}={cookie}; Path={MOUNT}/; HttpOnly; SameSite=Lax; Max-Age={604800 if cookie else 0}{secure}",
                )
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def do_POST(self):
            if urlsplit(self.path).path.startswith(API):
                self.api()
            else:
                self.send_error(404)

        def do_GET(self):
            path = urlsplit(self.path)
            if path.path.startswith(API):
                return self.api()
            if not path.path.startswith(MOUNT + "/"):
                return self.send_error(404)
            self.path = self.path[len(MOUNT) :]
            return super().do_GET()

        def do_HEAD(self):
            path = urlsplit(self.path).path
            if not path.startswith(MOUNT + "/") or path.startswith(API):
                return self.send_error(404)
            self.path = self.path[len(MOUNT) :]
            return super().do_HEAD()

    return Handler


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--site", required=True)
    p.add_argument("--db", required=True)
    p.add_argument("--origin", default="https://digbuild.press")
    p.add_argument("--port", type=int, default=18794)
    p.add_argument("--bind-profile")
    p.add_argument("--email")
    a = p.parse_args()
    app = Community(a.db, a.site, a.origin, Mail())
    if a.bind_profile:
        app.bind(a.bind_profile, a.email)
        return
    ThreadingHTTPServer(("127.0.0.1", a.port), handler(app)).serve_forever()


if __name__ == "__main__":
    main()
