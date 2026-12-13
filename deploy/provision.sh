#!/usr/bin/env bash
# Provisions or updates the production server from an operator workstation.
# Safe to re-run: Terraform, setup.sh and the Cloudflare rules are idempotent.
#
# Private configuration lives outside the checkout in $FORMS_CONFIG_DIR
# (default ~/.config/forms-production):
#   production.tfvars   Terraform variables (see terraform/production.tfvars.example)
#   cloudflare-token    Cloudflare API token, single line
#   forms.env           optional application settings (APP_ORIGIN, DISABLE_REGISTRATION)
#   deploy.env          optional deploy agent settings
# The Hetzner token comes from HCLOUD_TOKEN or the hcloud CLI context
# named by HCLOUD_CONTEXT (default "forms").
#
# Running this also limits SSH to the operator's current public address.
set -euo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
config=${FORMS_CONFIG_DIR:-$HOME/.config/forms-production}
ssh_key=${FORMS_SSH_KEY:-$HOME/.ssh/forms-production}
tf=(terraform -chdir="$here/terraform")

log() { printf '\n==> %s\n' "$*"; }
need() { [[ -s $1 ]] || { echo "Missing $1" >&2; exit 1; }; }

need "$config/production.tfvars"
need "$config/cloudflare-token"
need "$ssh_key"
CLOUDFLARE_API_TOKEN=$(tr -d '[:space:]' < "$config/cloudflare-token")
export CLOUDFLARE_API_TOKEN
if [[ -z ${HCLOUD_TOKEN:-} ]]; then
  HCLOUD_TOKEN=$(python3 -I - "${HCLOUD_CONTEXT:-forms}" <<'PY'
import os, sys, tomllib
path = os.path.expanduser("~/.config/hcloud/cli.toml")
with open(path, "rb") as f:
    contexts = tomllib.load(f).get("contexts", [])
match = [c["token"] for c in contexts if c.get("name") == sys.argv[1]]
if not match:
    sys.exit(f"No hcloud context named {sys.argv[1]}")
print(match[0])
PY
)
fi
export HCLOUD_TOKEN

log "Terraform"
ipv4=$(curl -fsS -4 --max-time 10 https://api.ipify.org)
cidrs="[\"$ipv4/32\""
if ipv6=$(curl -fsS -6 --max-time 5 https://api64.ipify.org 2>/dev/null) && [[ $ipv6 == *:* ]]; then
  cidrs+=", \"$(python3 -I -c 'import ipaddress,sys; print(ipaddress.ip_network(sys.argv[1] + "/64", strict=False))' "$ipv6")\""
fi
cidrs+="]"
"${tf[@]}" init -input=false -backend-config="path=$config/terraform.tfstate" >/dev/null
"${tf[@]}" apply -input=false -var-file="$config/production.tfvars" -var "admin_cidrs=$cidrs" ${TF_AUTO_APPROVE:+-auto-approve}
chmod 600 "$config"/terraform.tfstate*

ip=$("${tf[@]}" output -raw server_ipv4)
user=$("${tf[@]}" output -raw admin_user)
hostname=$("${tf[@]}" output -raw hostname)
zone=$("${tf[@]}" output -raw cloudflare_zone_id)

cat > "$config/ssh_config" <<EOF
Host forms-production
  HostName $ip
  User $user
  IdentityFile $ssh_key
  IdentitiesOnly yes
  UserKnownHostsFile $config/known_hosts
  StrictHostKeyChecking accept-new
EOF
ssh_cmd=(ssh -F "$config/ssh_config" forms-production)

log "Waiting for SSH and cloud-init on $ip"
for _ in $(seq 1 60); do
  "${ssh_cmd[@]}" -o ConnectTimeout=5 true 2>/dev/null && break
  sleep 5
done
"${ssh_cmd[@]}" 'sudo cloud-init status --wait >/dev/null || true'

log "Configuration files"
install_remote() { "${ssh_cmd[@]}" "sudo install -D -m 0600 -o root -g root /dev/stdin /etc/forms/$1"; }
if [[ -s $config/forms.env ]]; then
  install_remote forms.env < "$config/forms.env"
else
  printf 'APP_ORIGIN=https://%s\nTRUST_CLOUDFLARE=true\nDISABLE_REGISTRATION=false\n' "$hostname" | install_remote forms.env
fi
if [[ -s $config/deploy.env ]]; then
  install_remote deploy.env < "$config/deploy.env"
else
  repo=$(git -C "$here" remote get-url origin | sed -E 's#(git@github.com:|https://github.com/)##; s#\.git$##')
  printf '%s\n' \
    "FORMS_IMAGE_REPO=ghcr.io/$(tr '[:upper:]' '[:lower:]' <<<"$repo")" \
    "FORMS_CHANNEL_TAG=production" \
    "FORMS_SIGNER_IDENTITY=https://github.com/$repo/.github/workflows/main.yml@refs/heads/main" \
    "FORMS_SIGNER_ISSUER=https://token.actions.githubusercontent.com" | install_remote deploy.env
fi
printf 'TUNNEL_TOKEN=%s\n' "$("${tf[@]}" output -raw tunnel_token)" | install_remote cloudflared.env

log "Server setup"
tar -C "$here/server" -czf - . | "${ssh_cmd[@]}" 'rm -rf /tmp/forms-setup && mkdir -p /tmp/forms-setup && tar -xzf - -C /tmp/forms-setup'
"${ssh_cmd[@]}" "sudo FORMS_ADMIN_USER=$user bash /tmp/forms-setup/setup.sh && rm -rf /tmp/forms-setup"

log "Cloudflare rules for $hostname"
CLOUDFLARE_ZONE_ID=$zone FORMS_HOSTNAME=$hostname "$here/cloudflare/rules.sh"

log "Done. Connect with: ssh -F $config/ssh_config forms-production"
