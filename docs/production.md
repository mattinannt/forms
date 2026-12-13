# Production deployment reference

This describes the optional production setup in [`deploy/`](../deploy). It runs [forms.matti.sh](https://forms.matti.sh) and works for any single-server installation behind Cloudflare. Regular self-hosting with the root `compose.yaml` does not need any of it. See the [hosting guide](hosting.md).

## Architecture

```text
 Browser / API / MCP client
          │ HTTPS
          ▼
 Cloudflare edge (DNS, TLS, DDoS, WAF, rate limit, cache for /assets/*)
          │ outbound-only tunnel (QUIC/HTTP2, initiated by the server)
          ▼
 Hetzner Cloud server  ── no inbound ports except SSH from the operator's address
 ┌──────────────────────────────────────────────────────────────────────┐
 │ cloudflared (container, host network) ──► 127.0.0.1:3000             │
 │ forms (container, read-only, non-root) ──► /var/lib/forms/data       │
 │ systemd timers: forms-deploy (1 min), forms-backup (hourly),         │
 │                 forms-restore-test (weekly)                          │
 └──────────────────────────────────────────────────────────────────────┘
          ▲ pulls signed image by digest (anonymous, public package)
 GitHub Actions ──► GHCR  ghcr.io/<owner>/forms:sha-<commit>  and  :production
```

GitHub Actions never connects to the server and holds no server credentials. The server only pulls an image after verifying its keyless Sigstore signature from `main.yml` on `main`.

## Components

| Path                                   | Purpose                                                                      |
| -------------------------------------- | ---------------------------------------------------------------------------- |
| `deploy/terraform/`                    | Hetzner server, firewall and SSH key; Cloudflare tunnel, ingress and DNS     |
| `deploy/cloudflare/rules.sh`           | Host-scoped HTTPS redirect, cache, WAF and rate-limit rules (idempotent)     |
| `deploy/server/setup.sh`               | Idempotent Debian host configuration                                         |
| `deploy/server/compose.yaml`           | Production stack, installed as `/opt/forms/compose.yaml`                     |
| `deploy/server/bin/forms-deploy`       | Pull-based deploy agent with signature check, backup, health check, rollback |
| `deploy/server/bin/forms-backup`       | SQLite online backup with integrity check and rotation                       |
| `deploy/server/bin/forms-restore-test` | Restores the newest backup into an isolated, network-less container          |
| `deploy/server/bin/forms-status`       | One-screen operational summary                                               |
| `deploy/provision.sh`                  | Operator entry point that runs all of the above                              |
| `.github/workflows/main.yml`           | CI, security checks, image build, scan, signing, promotion and verification  |

## Server configuration

- Debian 13, Hetzner CX23 (2 vCPU, 4 GB RAM, 40 GB disk) in Falkenstein, with delete and rebuild protection.
- Administrative user `ops` (uid 1100) with key-only SSH and passwordless sudo. Root login, passwords and keyboard-interactive authentication are disabled. `AllowUsers ops`.
- Hetzner firewall and `ufw` allow only SSH inbound. The Hetzner rule is limited to the operator's address, which `provision.sh` refreshes on every run. Port 3000 is published on loopback only.
- Docker Engine from Docker's signed repository, log rotation (`10m × 5`), `live-restore` and `no-new-privileges` by default.
- Unattended security and Docker updates with automatic reboot at 03:30 UTC when required. Containers restart automatically.
- systemd-timesyncd, UTC, journald capped at 1 GB and 30 days, 2 GB swap.
- Host user `forms` (uid 1000) matches the container's `node` user and owns `/var/lib/forms/data` and `/var/lib/forms/backups` (mode 0700).

| Location                     | Contents                                                 |
| ---------------------------- | -------------------------------------------------------- |
| `/opt/forms/compose.yaml`    | Production stack                                         |
| `/opt/forms/.env`            | `FORMS_IMAGE=<repo>@sha256:…`, written by `forms-deploy` |
| `/opt/forms/scripts/`        | Operational scripts, linked into `/usr/local/bin`        |
| `/etc/forms/forms.env`       | Application settings (0600)                              |
| `/etc/forms/deploy.env`      | Image repository, channel tag and expected signer (0600) |
| `/etc/forms/cloudflared.env` | Tunnel token (0600)                                      |
| `/var/lib/forms/data/`       | SQLite database and WAL                                  |
| `/var/lib/forms/backups/`    | Compressed, verified backups                             |
| `/var/lib/forms/deploy/`     | `current`, `previous`, `history`, `failed` digests       |

### Containers

`forms` runs read-only with a 64 MB `/tmp` tmpfs, all capabilities dropped, `no-new-privileges`, an init process, 1.5 GB memory without swap, 1.5 CPUs and 256 PIDs. A 20 second stop grace period lets in-flight requests finish. `cloudflared` runs read-only on the host network with 256 MB and half a CPU. Both restart unless stopped and have health checks.

## Environment variables

| Variable                                       | Where                        | Production value                                                                                  |
| ---------------------------------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------- |
| `APP_ORIGIN`                                   | `/etc/forms/forms.env`       | `https://forms.matti.sh`                                                                          |
| `TRUST_CLOUDFLARE`                             | `/etc/forms/forms.env`       | `true` (origin reachable only via tunnel)                                                         |
| `DISABLE_REGISTRATION`                         | `/etc/forms/forms.env`       | `false`                                                                                           |
| `NODE_ENV`, `DATABASE_PATH`                    | `compose.yaml`               | `production`, `/data/forms.sqlite`                                                                |
| `FORMS_REVISION`                               | image build argument         | Git commit, reported by `/health`                                                                 |
| `FORMS_IMAGE`                                  | `/opt/forms/.env`            | Deployed image digest                                                                             |
| `FORMS_IMAGE_REPO`, `FORMS_CHANNEL_TAG`        | `/etc/forms/deploy.env`      | `ghcr.io/<owner>/forms`, `production`                                                             |
| `FORMS_SIGNER_IDENTITY`, `FORMS_SIGNER_ISSUER` | `/etc/forms/deploy.env`      | `https://github.com/<owner>/forms/.github/workflows/main.yml@refs/heads/main`, GitHub OIDC issuer |
| `TUNNEL_TOKEN`                                 | `/etc/forms/cloudflared.env` | From Terraform output                                                                             |

`TRUST_CLOUDFLARE=true` is safe here because the application port listens on loopback only and the firewalls drop every other inbound connection, so `CF-Connecting-IP` can only come from Cloudflare through the tunnel.

## Provisioning

Requirements on the operator workstation: Terraform 1.9 or later, `hcloud`, `jq`, `curl`, `python3` and SSH.

1. Create a Hetzner Cloud project and add a read/write token as an `hcloud` context: `hcloud context create forms`.
2. Create a Cloudflare API token with Account › Cloudflare Tunnel › Edit and, for the one zone, Zone › Read, DNS › Edit, Zone WAF › Edit, Cache Rules › Edit and Single Redirect › Edit. Save it to `~/.config/forms-production/cloudflare-token` with mode 0600.
3. Create an SSH key at `~/.ssh/forms-production` and copy `deploy/terraform/production.tfvars.example` to `~/.config/forms-production/production.tfvars`.
4. Run `./deploy/provision.sh`. It applies Terraform with local state in `~/.config/forms-production/terraform.tfstate`, writes an SSH config there, installs configuration files, runs `setup.sh` and applies the Cloudflare rules.
5. Make the GHCR package public once after the first image is published (Package settings › Change visibility), so the server can pull without credentials.
6. In GitHub, create the `production` environment limited to the `main` branch and set the repository variable `PRODUCTION_URL`.

Connect with `ssh -F ~/.config/forms-production/ssh_config forms-production`. If your address changed, rerun `./deploy/provision.sh` to update the SSH allowlist. The Hetzner Console and rescue system remain available as a last resort.

Terraform state contains the tunnel credential. Keep `~/.config/forms-production` private and backed up. Never commit it.

## Cloudflare configuration

All changes are scoped to the Forms hostname. Zone-wide settings are not modified.

- Remotely managed tunnel with one ingress rule, `forms.matti.sh → http://127.0.0.1:3000`, and a catch-all 404. A proxied CNAME points the hostname at the tunnel.
- `forms_https`: 301 redirect from HTTP to HTTPS. The application also sends HSTS.
- `forms_cache_bypass`: never cache `/api/*`, `/health` or `/openapi.json`.
- `forms_cache_assets`: cache fingerprinted `/assets/*` using the origin's `immutable` headers. HTML is not cached.
- `forms_methods`: block methods other than GET, HEAD and POST, and POST outside `/api/v1/`.
- `forms_auth_ratelimit`: block an IP for 10 seconds after more than 10 sign-in, registration or submission requests in 10 seconds. The application applies its own per-minute limits behind this.
- DDoS protection and the free managed ruleset apply automatically.
- The application sets Content-Security-Policy, HSTS, `X-Frame-Options`, `Referrer-Policy: no-referrer` and related headers itself.

## Deployment

1. A change is merged into `main`.
2. `main.yml` calls the CI workflow (lint, type check, unit, API contract, dependency audit, build, browser and accessibility tests, Docker and infrastructure checks) and the Security workflow (CodeQL).
3. The `image` job builds once, pushes `ghcr.io/<owner>/forms:sha-<commit>` with an SBOM and SLSA provenance, scans the digest with Trivy (fails on fixable high or critical findings), signs it with cosign and records a GitHub build attestation.
4. The `deploy` job in the `production` environment points the `production` tag at that exact digest and waits until `https://forms.matti.sh/health` reports the commit.
5. Within a minute, `forms-deploy` on the server notices the new digest, verifies the signature, takes a backup, pulls and starts the new container and checks its health. On failure it restores the previous image and, if the schema changed, the pre-deployment backup. The workflow then fails and restores the tag.

The agent also refuses a tag that points at a release built from an older commit than the running one, so a moved tag cannot silently downgrade production. Only an explicit `forms-deploy <digest>` rolls back. Only one `main.yml` run proceeds at a time. Pull request code runs only on GitHub-hosted runners and can never produce a signature the server accepts.

Expect a few seconds of unavailability while the container is replaced.

The pipeline ships only the application image. Changes under `deploy/` (scripts, Compose file, host configuration, Cloudflare rules) reach the server when an operator reruns `./deploy/provision.sh`.

### Manual rollback

```sh
ssh -F ~/.config/forms-production/ssh_config forms-production
sudo cat /var/lib/forms/deploy/history          # pick a previous digest
sudo forms-deploy sha256:<digest>                # verifies the signature and deploys it
```

The agent rolls forward to the `production` tag on its next run, within a minute. To stay on the older release, first pause the agent with `sudo systemctl stop forms-deploy.timer`, then point the tag at the same digest with `GHCR_USER=… GHCR_TOKEN=… .github/scripts/retag.sh <owner>/forms sha256:<digest> production` (a token with `write:packages`) and start the timer again. A fix merged to `main` also rolls forward normally. Code and data roll back separately. If a migration must be undone, restore the matching pre-deployment backup (see below).

## Backups and restoration

- `forms-backup hourly` uses the SQLite backup API, so the copy is consistent with the WAL. It checks `PRAGMA integrity_check`, compresses with zstd and verifies the archive.
- Retention: 24 hourly, 14 daily (first backup of each day), 10 pre-deployment and 5 manual backups.
- `forms-restore-test` runs weekly. It starts the deployed image on the newest backup with no network, waits for it to become healthy and logs record counts. Run it any time with `sudo forms-restore-test`.

These backups stay on the server. They protect against bad deployments and operator mistakes but not against losing the server. Add an encrypted off-site copy, for example restic to a Hetzner Storage Box or object storage, before collecting data you cannot afford to lose.

### Restore production from a backup

```sh
sudo forms-backup manual                          # keep the current state too
cd /opt/forms && sudo docker compose stop forms
sudo -u forms sh -c 'cd /var/lib/forms/data && mkdir -p ../replaced && mv forms.sqlite* ../replaced/'
sudo sh -c 'zstd -dc /var/lib/forms/backups/<backup>.sqlite.zst > /var/lib/forms/data/forms.sqlite'
sudo chown forms:forms /var/lib/forms/data/forms.sqlite && sudo chmod 600 /var/lib/forms/data/forms.sqlite
sudo docker compose up -d --wait
```

Restoring brings back sessions and API tokens that were valid at backup time. Revoke anything that was revoked since.

## Monitoring

This deployment currently has no external monitoring service. Available signals:

- `main.yml` fails visibly if a release does not become healthy.
- `sudo forms-status` shows health, version, container restarts, tunnel readiness, backup age, failed timers, disk, memory and CPU.
- `journalctl -u forms-deploy -u forms-backup -u forms-restore-test` and `docker compose logs` for application output. Logs rotate automatically.
- The Cloudflare dashboard shows HTTP status codes, security events and tunnel health.

For unattended alerting, add an external uptime check on `/health` and a heartbeat ping at the end of `forms-backup`. Do not send form responses or credentials to monitoring services.

## Routine maintenance

- Security updates install automatically. Check `forms-status` occasionally.
- Bump the pinned `cloudflared` image in `deploy/server/compose.yaml` and rerun `provision.sh`.
- Rerun `provision.sh` after changing anything in `deploy/`. It is idempotent.
- Review dependency and CodeQL alerts in GitHub.

## Incident response

1. Check `https://forms.matti.sh/health`, then `sudo forms-status` on the server.
2. Application down, tunnel up: `docker compose -f /opt/forms/compose.yaml logs forms`, then roll back if a deployment caused it.
3. Tunnel down: check `docker compose logs cloudflared` and the tunnel in the Cloudflare dashboard. Recreate the token with `provision.sh` if it was revoked.
4. Suspected compromise: disable registration in `/etc/forms/forms.env`, restart, rotate the tunnel token by tainting it in Terraform, revoke affected API tokens and review the `activity` table.
5. Abuse: block addresses or paths with a Cloudflare custom rule scoped to the hostname, or set `DISABLE_REGISTRATION=true`.

## Scaling

The CX23 handles a moderate single-tenant or small multi-tenant load. Upgrade vertically first (`server_type = "cx33"` and `terraform apply`; the disk only grows). Beyond one server, follow the scaling path in the [architecture notes](architecture.md): a shared database, shared rate limits and several stateless application containers.

## Estimated monthly cost

| Item                                   | Cost         |
| -------------------------------------- | ------------ |
| Hetzner CX23, Falkenstein, IPv4 + IPv6 | about €6     |
| Cloudflare Free plan, tunnel and rules | €0           |
| GitHub Actions and GHCR (public repo)  | €0           |
| **Total**                              | **about €6** |

Adding a Hetzner Storage Box BX11 for off-site backups costs €3.20.

## Known limitations

- No email-based account recovery. A user who loses their password needs an operator.
- Public registration has no CAPTCHA or email verification. Edge and application rate limits slow abuse but do not prevent slow, distributed account creation.
- Rate limits are process-local and reset on restart.
- No automatic data retention or deletion policy. Operators handle GDPR requests manually.
- Backups are local only, and there is no external alerting.
- A public deployment in Germany needs an imprint (Impressum) and privacy policy.
