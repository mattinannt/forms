#!/usr/bin/env bash
# Idempotently adds or updates host-scoped Cloudflare rules for Forms.
#
# Every rule matches only FORMS_HOSTNAME and carries a ref beginning with
# "forms_". Other rules in the zone's phase entrypoints are preserved:
# rules are added or patched one at a time, never by replacing a ruleset.
#
# Required environment: CLOUDFLARE_API_TOKEN, CLOUDFLARE_ZONE_ID, FORMS_HOSTNAME
# Token permissions: Zone WAF Edit, Cache Rules Edit, Single Redirect Edit
# (Dynamic Redirect), all limited to the one zone.
set -euo pipefail

: "${CLOUDFLARE_API_TOKEN:?}" "${CLOUDFLARE_ZONE_ID:?}" "${FORMS_HOSTNAME:?}"
api=https://api.cloudflare.com/client/v4/zones/$CLOUDFLARE_ZONE_ID
host=$FORMS_HOSTNAME
[[ $host =~ ^[a-z0-9.-]+$ ]] || { echo "Invalid hostname." >&2; exit 2; }
h="http.host eq \"$host\""

cf() {
  local method=$1 path=$2 body=${3:-}
  local args=(-sS -X "$method" -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H "Content-Type: application/json")
  [[ -n $body ]] && args+=(--data "$body")
  curl "${args[@]}" "$api$path"
}

upsert() {
  local phase=$1 rule=$2 ref entry ruleset_id rule_id result
  ref=$(jq -r .ref <<<"$rule")
  entry=$(cf GET "/rulesets/phases/$phase/entrypoint")
  if [[ $(jq -r .success <<<"$entry") != true ]]; then
    if jq -e '.errors[]? | select(.code == 10003)' <<<"$entry" >/dev/null; then
      result=$(cf PUT "/rulesets/phases/$phase/entrypoint" "$(jq -n --argjson r "$rule" '{rules: [$r]}')")
      report "$phase" "$ref" created "$result"
      return
    fi
    report "$phase" "$ref" read "$entry"
    return
  fi
  ruleset_id=$(jq -r .result.id <<<"$entry")
  rule_id=$(jq -r --arg ref "$ref" '[.result.rules[]? | select(.ref == $ref)][0].id // empty' <<<"$entry")
  if [[ -n $rule_id ]]; then
    result=$(cf PATCH "/rulesets/$ruleset_id/rules/$rule_id" "$rule")
    report "$phase" "$ref" updated "$result"
  else
    result=$(cf POST "/rulesets/$ruleset_id/rules" "$rule")
    report "$phase" "$ref" added "$result"
  fi
}

failures=0
report() {
  local phase=$1 ref=$2 action=$3 result=$4
  if [[ $(jq -r .success <<<"$result") == true ]]; then
    echo "$phase: $ref $action"
  else
    echo "$phase: $ref FAILED ($action): $(jq -c .errors <<<"$result")" >&2
    failures=$((failures + 1))
  fi
}

# HTTPS only. The application also sends HSTS.
upsert http_request_dynamic_redirect "$(jq -n --arg e "($h and not ssl)" '{
  ref: "forms_https", description: "Forms: redirect HTTP to HTTPS", expression: $e,
  action: "redirect",
  action_parameters: { from_value: {
    status_code: 301, preserve_query_string: true,
    target_url: { expression: "concat(\"https://\", http.host, http.request.uri.path)" } } } }')"

# Never cache the API, health or OpenAPI document. Responses with cookies
# are never cached by Cloudflare by default; this makes it explicit.
upsert http_request_cache_settings "$(jq -n --arg e "($h and (starts_with(http.request.uri.path, \"/api/\") or http.request.uri.path in {\"/health\" \"/openapi.json\"}))" '{
  ref: "forms_cache_bypass", description: "Forms: bypass cache for API and health", expression: $e,
  action: "set_cache_settings", action_parameters: { cache: false } }')"

# Fingerprinted build assets are immutable; respect the origin headers.
upsert http_request_cache_settings "$(jq -n --arg e "($h and starts_with(http.request.uri.path, \"/assets/\"))" '{
  ref: "forms_cache_assets", description: "Forms: cache fingerprinted assets", expression: $e,
  action: "set_cache_settings",
  action_parameters: { cache: true, edge_ttl: { mode: "respect_origin" }, browser_ttl: { mode: "respect_origin" } } }')"

# Only the methods and paths the application serves.
upsert http_request_firewall_custom "$(jq -n --arg e "($h and (not http.request.method in {\"GET\" \"HEAD\" \"POST\"} or (http.request.method eq \"POST\" and not starts_with(http.request.uri.path, \"/api/v1/\"))))" '{
  ref: "forms_methods", description: "Forms: block unsupported methods", expression: $e,
  action: "block" }')"

# Edge throttle for password hashing and public submissions. The application
# applies its own per-minute limits behind this.
upsert http_ratelimit "$(jq -n --arg e "($h and http.request.uri.path in {\"/api/v1/login\" \"/api/v1/register\" \"/api/v1/submit\"})" '{
  ref: "forms_auth_ratelimit", description: "Forms: throttle sign-in, registration and submissions", expression: $e,
  action: "block",
  ratelimit: { characteristics: ["cf.colo.id", "ip.src"], period: 10, requests_per_period: 10, mitigation_timeout: 10 } }')"

exit $((failures > 0))
