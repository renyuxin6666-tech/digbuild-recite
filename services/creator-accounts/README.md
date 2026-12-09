# Creator accounts and public comments

The published collection stays on GitHub Pages. This companion service runs at `https://digbuild.press/digbuild-recite/` with its own database, process and session cookie. The public profile registry associates stable profile IDs with specific assets. The operator binds an existing profile to an email address on the server. Any email address that receives and confirms its code can sign in. New accounts start with an empty dashboard.

Public comments use the visitor’s chosen public name. The service marks a comment as the asset creator’s only when the verified account owns that profile. A comment author or asset owner can remove the comment. Private replies are accepted only for a matching asset and source digest and remain scoped to the receiving account. The historical Huayan citation comes from the verified archive. Comments and private notes do not increase that count.

## Local checks

From the public repository root, with Python 3.10+ and OpenSSL installed:

```sh
python3 -B -m unittest discover -s services/creator-accounts -v
python3 -B services/creator-accounts/server.py --site docs --db /tmp/recite-local/accounts.sqlite3 --origin http://127.0.0.1:18794
```

Open `http://127.0.0.1:18794/digbuild-recite/creators/`. With email delivery off, the private dashboard remains gated and the public profile can be browsed. Tests use an injected mailbox. The production service only supports TLS SMTP.

## Independent Tencent Cloud deployment

Use a checkout of the approved public release at `/opt/recite-creators/current`. Install the unit and mail template on the server:

```sh
sudo install -m 644 services/creator-accounts/recite-creators.service /etc/systemd/system/recite-creators.service
sudo install -d -m 700 /etc/recite-creators
sudo test -e /etc/recite-creators/mail.env || sudo install -m 600 services/creator-accounts/mail.env.example /etc/recite-creators/mail.env
sudo systemctl daemon-reload
sudo systemctl enable --now recite-creators.service
curl -fsS http://127.0.0.1:18794/digbuild-recite/api/community/status
```

Install the supplied nginx location inside the existing TLS virtual host for `digbuild.press`, test with `sudo nginx -t` and reload nginx. Existing routes keep their own upstream. Check the public status URL and the private `/api/community/me` endpoint (401 without a session). Set the SMTP host, TLS mode, verified sender and relay credentials in the server-only mail file. Use `starttls` with port 587 or `implicit` with port 465. Confirm delivery to a controlled inbox using this same relay before setting `RECITE_MAIL_LIVE=1`. Restart only `recite-creators.service` and complete the sign-in flow.

While the service is running, bind the agreed email using the service account, the same registry and the same private database:

```sh
read -r -p "Verified owner email: " owner_email
sudo -u recite-creators python3 -B /opt/recite-creators/current/services/creator-accounts/server.py --site /opt/recite-creators/current/docs --db /var/lib/recite-creators/accounts.sqlite3 --bind-profile ren-yuxin --email "$owner_email"
unset owner_email
```

Back up the SQLite database with SQLite’s online backup facility into private operator storage. Keep the database and mail environment outside the public repository and its Release archives. The old browser-only inbox remains on the original device. Previously downloaded signed replies for a linked asset can be imported after login.
