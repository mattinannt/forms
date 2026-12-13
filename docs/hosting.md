# Self-hosting and production operations

## Quick start

Use a machine with Docker Compose v2 and persistent local disk. Start with at least 1 GiB of available memory for the application. Three simultaneous scrypt operations alone can consume about 384 MiB.

```sh
git clone https://github.com/mattinannt/forms.git
cd forms
cp .env.example .env
docker compose up --build --wait
curl --fail http://localhost:3000/health
```

Open [Forms](http://localhost:3000) and create an account. Compose publishes only on the host's loopback interface. The non-root process writes to a named volume mounted at `/data`. Keep that volume when upgrading.

Without Docker, install Node.js 24.22.3, run `npm ci --ignore-scripts && npm run build && npm start`. Set variables in the process environment. The Node listener accepts connections on all interfaces, so restrict inbound traffic. The database defaults to `data/forms.sqlite`.

| Variable             | Default                       | Purpose                                                                               |
| -------------------- | ----------------------------- | ------------------------------------------------------------------------------------- |
| APP_ORIGIN           | `http://localhost:3000`       | Exact external origin for browser requests and secure cookies                         |
| DISABLE_REGISTRATION | false                         | Set true to stop new accounts after onboarding                                        |
| TRUST_CLOUDFLARE     | false                         | Use the Cloudflare client IP header only behind an exclusive, trusted Cloudflare path |
| DATABASE_PATH        | /data/forms.sqlite in Compose | Persistent SQLite location                                                            |
| PORT                 | 3000                          | Internal HTTP port for standalone Node                                                |

## Deploying behind Cloudflare Tunnel

Use one persistent Linux host and a Cloudflare Tunnel. The tunnel handles inbound connectivity while Forms and SQLite run together. The optional [`deploy/`](../deploy) directory automates this setup on Hetzner Cloud with Terraform, signed pull-based releases and local backups. See the [production deployment reference](production.md). The manual steps are:

1. Add the domain to your Cloudflare account. Create a remotely managed tunnel and install its connector as a service on the Docker host. Follow the [Cloudflare Tunnel guide](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/get-started/). Keep the connector credential outside the checkout.
2. Set `APP_ORIGIN=https://forms.matti.sh` in the Compose environment. Set `TRUST_CLOUDFLARE=true` only if all traffic comes through the tunnel and local processes are trusted. Recreate with `docker compose up -d --build`.
3. Configure the tunnel's public hostname as `forms.matti.sh` and its HTTP service as `http://127.0.0.1:3000`. Keep port 3000 closed to external traffic. Enforce HTTPS. Bypass caching for `/api/*` and never cache responses carrying cookies. Apply edge rate limits to registration and submission traffic.
4. Verify HTTPS, registration, a private workspace and a public submission. Check that the session cookie has Secure and HttpOnly. Set up uptime checks for `/health`, disk alerts, encrypted backups and a restoration drill.

Any HTTPS reverse proxy that preserves Origin can serve the same purpose. Leave Cloudflare trust off with other proxies. Rate limits then apply to the proxy address. Plan separate edge throttling and test shared networks.

## Backup and restore

Run the following from the Compose directory. This makes a consistent cold backup including SQLite journal files. Use a protected, encrypted destination outside the checkout and schedule downtime.

```sh
umask 077
backup_dir=$(mktemp -d "$HOME/forms-backup.XXXXXXXX")
docker compose stop forms
docker compose cp forms:/data/. "$backup_dir/"
docker compose start forms
test -s "$backup_dir/forms.sqlite"
```

For a restore, start with a clean checkout at the backed-up revision on an isolated host. Set `backup_dir` to the directory containing the backed-up SQLite file. Use a new Compose project name so the target volume is empty. Keep the existing instance and volume intact. Both hosts must use the same compatible database version.

```sh
export COMPOSE_PROJECT_NAME=forms-restore
docker compose build
tar -C "$backup_dir" -cf - . | docker compose run --rm --no-deps -T forms \
  sh -ec 'test ! -e /data/forms.sqlite && tar -x -C /data'
docker compose up --wait
```

Confirm record counts, sign-in and response history before switching traffic. Restoring credentials can re-enable sessions and tokens revoked after the backup. Invalidate those credentials before exposing a restored server.

## Upgrades and limits

Back up first. Check out a reviewed release or commit and run `docker compose up --build --wait`. Database migrations run on startup. Roll back code and storage together.

This release uses single-host SQLite with WAL and process-local limits. Do not mount the volume over NFS or run concurrent replicas. Monitor memory usage for large exports and disk growth from historical submissions. Data is retained until an operator intervenes. Establish a retention, incident response, account recovery and abuse-management process before a public launch. No automatic external backups, mail service or analytics are included.
