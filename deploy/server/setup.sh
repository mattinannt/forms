#!/usr/bin/env bash
# Idempotent host configuration for a single-server Forms deployment on
# Debian 13. Run as root from the directory containing this file:
#   sudo FORMS_ADMIN_USER=ops bash setup.sh
# Expects /etc/forms/forms.env, /etc/forms/deploy.env and
# /etc/forms/cloudflared.env to be installed separately (see provision.sh).
set -euo pipefail
umask 022

admin_user=${FORMS_ADMIN_USER:?set FORMS_ADMIN_USER}
src=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
cosign_version=v3.1.6
cosign_sha256=318a99ade4156a0c4113aa983b46c0a0830fa7896a096c63121ee47b610a94c6
docker_key_fingerprint=9DC858229FC7DD38854AE2D88D81803C0EBFCD88

log() { printf '==> %s\n' "$*"; }

[[ $(id -u) == 0 ]] || { echo "Run as root." >&2; exit 1; }
id "$admin_user" >/dev/null
# shellcheck source=/dev/null
. /etc/os-release
[[ $ID == debian ]] || { echo "Debian is required." >&2; exit 1; }

log "Packages"
export DEBIAN_FRONTEND=noninteractive
apt-get update -q
apt-get install -yq --no-install-recommends ca-certificates curl gnupg jq sqlite3 zstd \
  unattended-upgrades apt-listchanges ufw systemd-timesyncd needrestart

log "Docker Engine"
install -d -m 0755 /etc/apt/keyrings
if [[ ! -s /etc/apt/keyrings/docker.asc ]]; then
  curl -fsSL https://download.docker.com/linux/debian/gpg -o /tmp/docker.asc
  grep -q "fpr:::::::::${docker_key_fingerprint}:" <<<"$(gpg --show-keys --with-colons /tmp/docker.asc)" \
    || { echo "Unexpected Docker signing key." >&2; exit 1; }
  install -m 0644 /tmp/docker.asc /etc/apt/keyrings/docker.asc
fi
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian ${VERSION_CODENAME} stable" \
  > /etc/apt/sources.list.d/docker.list
install -d -m 0755 /etc/docker
cat > /etc/docker/daemon.json <<'JSON'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "5" },
  "live-restore": true,
  "no-new-privileges": true
}
JSON
apt-get update -q
apt-get install -yq docker-ce docker-ce-cli containerd.io docker-compose-plugin docker-buildx-plugin
systemctl enable --now docker
systemctl reload docker || systemctl restart docker

log "Automatic security updates"
cat > /etc/apt/apt.conf.d/20auto-upgrades <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
CONF
cat > /etc/apt/apt.conf.d/52forms-unattended-upgrades <<'CONF'
Unattended-Upgrade::Origins-Pattern {
  "origin=Debian,codename=${distro_codename},label=Debian";
  "origin=Debian,codename=${distro_codename}-security,label=Debian-Security";
  "origin=Debian,codename=${distro_codename}-updates";
  "origin=Docker,label=Docker CE";
};
Unattended-Upgrade::Remove-Unused-Dependencies "true";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "03:30";
CONF

log "Time synchronization"
systemctl enable --now systemd-timesyncd
timedatectl set-ntp true
timedatectl set-timezone UTC

log "Journald retention"
install -d /etc/systemd/journald.conf.d
cat > /etc/systemd/journald.conf.d/forms.conf <<'CONF'
[Journal]
SystemMaxUse=1G
MaxRetentionSec=30day
CONF
systemctl restart systemd-journald

log "Swap"
if [[ ! -f /swapfile ]]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
fi
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
grep -q /swapfile <<<"$(swapon --show)" || swapon /swapfile
echo 'vm.swappiness=10' > /etc/sysctl.d/60-forms.conf
sysctl -q --system

log "SSH hardening"
cat > /etc/ssh/sshd_config.d/10-forms.conf <<CONF
PermitRootLogin no
PasswordAuthentication no
KbdInteractiveAuthentication no
PubkeyAuthentication yes
AllowUsers ${admin_user}
MaxAuthTries 3
LoginGraceTime 30
X11Forwarding no
AllowAgentForwarding no
CONF
sshd -t
systemctl reload ssh

log "Host firewall"
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment ssh
ufw --force enable

log "Service account and storage"
# The container runs as uid 1000 (node); the host account owns its data.
if ! id forms >/dev/null 2>&1; then
  if getent passwd 1000 >/dev/null; then echo "uid 1000 is taken." >&2; exit 1; fi
  groupadd --system --gid 1000 forms
  useradd --system --uid 1000 --gid 1000 --home-dir /var/lib/forms --shell /usr/sbin/nologin forms
fi
install -d -m 0755 -o root -g root /var/lib/forms /opt/forms /opt/forms/scripts
install -d -m 0700 -o forms -g forms /var/lib/forms/data /var/lib/forms/backups
install -d -m 0700 -o root -g root /var/lib/forms/deploy /etc/forms

log "Cosign ${cosign_version}"
if [[ ! -x /usr/local/bin/cosign ]] || ! grep -q "${cosign_version#v}" <<<"$(/usr/local/bin/cosign version 2>/dev/null)"; then
  curl -fsSL -o /tmp/cosign "https://github.com/sigstore/cosign/releases/download/${cosign_version}/cosign-linux-amd64"
  echo "${cosign_sha256}  /tmp/cosign" | sha256sum -c -
  install -m 0755 /tmp/cosign /usr/local/bin/cosign
fi

log "Forms files"
install -m 0644 "$src/compose.yaml" /opt/forms/compose.yaml
for f in forms-deploy forms-backup forms-restore-test forms-status; do
  install -m 0755 "$src/bin/$f" /opt/forms/scripts/$f
  ln -sf /opt/forms/scripts/$f /usr/local/bin/$f
done
install -m 0644 "$src"/systemd/* /etc/systemd/system/
for f in forms.env deploy.env cloudflared.env; do
  [[ -s /etc/forms/$f ]] || { echo "Missing /etc/forms/$f." >&2; exit 1; }
  chmod 0600 /etc/forms/$f
done
systemctl daemon-reload
systemctl enable --now forms-deploy.timer forms-backup.timer forms-restore-test.timer

log "Done"
