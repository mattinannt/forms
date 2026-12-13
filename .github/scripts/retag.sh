#!/usr/bin/env bash
# Points a GHCR tag at an existing manifest without rewriting it, so the
# tag resolves to exactly the signed digest.
#
# Usage: retag.sh <owner/name> <sha256:digest> <tag>
#        retag.sh <owner/name> --resolve <tag>   prints the tag's digest
# Environment: GHCR_USER, GHCR_TOKEN
set -euo pipefail

repo=$1
accept="application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json"
token=$(curl -fsS -u "${GHCR_USER:?}:${GHCR_TOKEN:?}" \
  "https://ghcr.io/token?service=ghcr.io&scope=repository:${repo}:pull,push" | jq -er .token)

if [[ $2 == --resolve ]]; then
  curl -sSI -H "Authorization: Bearer $token" -H "Accept: $accept" \
    "https://ghcr.io/v2/${repo}/manifests/$3" |
    tr -d '\r' | awk -F': ' 'tolower($1)=="docker-content-digest"{print $2}'
  exit 0
fi

digest=$2 tag=$3
[[ $digest =~ ^sha256:[a-f0-9]{64}$ ]] || { echo "invalid digest" >&2; exit 2; }
body=$(mktemp)
headers=$(mktemp)
trap 'rm -f "$body" "$headers"' EXIT
curl -fsS -D "$headers" -o "$body" -H "Authorization: Bearer $token" -H "Accept: $accept" \
  "https://ghcr.io/v2/${repo}/manifests/${digest}"
type=$(tr -d '\r' < "$headers" | awk -F': ' 'tolower($1)=="content-type"{print $2}')
[[ "sha256:$(sha256sum "$body" | cut -d' ' -f1)" == "$digest" ]] || { echo "digest mismatch" >&2; exit 1; }
curl -fsS -X PUT -H "Authorization: Bearer $token" -H "Content-Type: $type" \
  --data-binary @"$body" "https://ghcr.io/v2/${repo}/manifests/${tag}" >/dev/null
echo "ghcr.io/${repo}:${tag} -> ${digest}"
