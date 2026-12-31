# Running Guffin on a VPS

One Ubuntu 24.04 server with 4 GB of memory runs everything: Caddy for HTTPS,
the frontend, the backend and Postgres 18. The files are in `deploy/`.

```text
browser ──► Caddy :443 ──► frontend :3000 ──► backend :4000 ──► Postgres :5432
```

Only Caddy is reachable from outside; the rest listens on `127.0.0.1`.

## Set it up once

1. Install Node 24 (`/usr/bin/node`), Postgres 18 from the PostgreSQL apt
   repository, Caddy and git. Open only ports 22, 80 and 443:

   ```sh
   sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw enable
   ```

2. Make the user and fetch the code:

   ```sh
   sudo useradd --system --home-dir /srv/guffin --shell /usr/sbin/nologin guffin
   sudo install -d -o guffin -g guffin /srv/guffin
   sudo -u guffin git clone <repository> /srv/guffin
   ```

3. Tune Postgres and make the database. The role needs `CREATEROLE` because the
   first migration makes `anon` and `authenticated`.

   ```sh
   sudo cp /srv/guffin/deploy/postgres/guffin.conf /etc/postgresql/18/main/conf.d/
   sudo systemctl restart postgresql
   sudo -u postgres createuser --createrole --pwprompt guffin
   sudo -u postgres createdb --owner guffin guffin
   ```

4. Fill in `backend/.env` and `frontend/.env` from their `.env.example`, owned
   by `guffin` with mode 600. `SITE_URL` is the public
   `https://` address and `BACKEND_SECRET` a shared secret; both are the same in
   the two files. `CRON_SECRET` has to be set or the schedule does nothing.
   `REPORTS_EMAIL` is who reads the reports members send; without it they only
   wait in `account_reports`.
   Leave `SEED_LOGIN` empty: it lets anyone sign in as a test account.

5. Install the services. Change the domain in `deploy/Caddyfile` first if it is
   not `guffin.film`.

   ```sh
   cd /srv/guffin
   sudo cp deploy/systemd/* /etc/systemd/system/
   sudo cp deploy/tmpfiles.conf /etc/tmpfiles.d/guffin.conf
   sudo cp deploy/Caddyfile /etc/caddy/Caddyfile
   sudo systemd-tmpfiles --create
   sudo systemctl daemon-reload
   sudo systemctl enable guffin-backend guffin-frontend
   sudo systemctl enable --now guffin-backup.timer
   sudo systemctl reload caddy
   sudo deploy/deploy.sh
   ```

To bring an existing database along, restore it before the last command, and
copy `backend/.media` too. The two roles have to exist first:

```sh
sudo -u postgres psql -c "create role anon" -c "create role authenticated" \
  -c "grant anon, authenticated to guffin"
pg_restore --no-owner --exit-on-error --dbname "$DATABASE_URL" guffin.dump
```

## Moderators

Reports are decided at `/moderation`, which only a moderator can open. There is
no page to make someone one; it takes this statement, with their username:

```sh
sudo -u postgres psql guffin -c "insert into moderators (account_id) select id from accounts where username = '<username>'"
```

Delete the row to end it. What each of them decided is in `moderation_actions`.

## Every release

`sudo /srv/guffin/deploy/deploy.sh` pulls, builds, takes a backup, migrates,
restarts both sides and checks that they answer.

## Restarts and memory

systemd starts both sides after a reboot and two seconds after a crash. Each
Node process keeps its heap under 256 MB. Under 20 requests at once the backend
peaked at 467 MB and the frontend at 357 MB; systemd restarts them at 768 MB and
640 MB. On a server with 8 GB, raise `--max-old-space-size` to 512, both
`Memory` lines with it, and `shared_buffers` to 2GB.

Answers of other services older than 60 days are cleared from `backend/.cache`.

```sh
systemctl status guffin-backend guffin-frontend
journalctl -u guffin-backend -f
```

Postgres logs every query that takes longer than half a second.

## Backups

`guffin-backup.timer` saves the database and the uploads to
`/var/backups/guffin` every night and keeps 14 days. A backup on the same disk
does not survive losing the server: copy that folder somewhere else every day,
for example with `rclone` or the provider's snapshots.

To restore, stop both services, make an empty database, use the `pg_restore`
command above and unpack the uploads:

```sh
sudo -u guffin tar -xzf /var/backups/guffin/<time>.media.tar.gz -C /srv/guffin/backend
```

## Behind Cloudflare

Rate limits count by the address Caddy sees, and `deploy/Caddyfile` drops
`Cf-Connecting-Ip` because anyone could send it. When Cloudflare stands in
front, let only its addresses reach ports 80 and 443 and remove the two
`-Cf-` lines and the `X-Real-IP` line.
