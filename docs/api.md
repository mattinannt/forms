# HTTP API and MCP

The running server provides [OpenAPI 3.1](http://localhost:3000/openapi.json) at `/openapi.json`. Every operation accepts a JSON object via POST under `/api/v1/`. The schema describes inputs, success payloads, and authentication. The server rejects unknown properties.

## Create and publish a form

Generate a personal token in **Team & API**. Store it in a secret manager and expose it to this shell as `FORMS_TOKEN`. Use a dedicated account with the fewest necessary workspace permissions. The example needs Bash, curl and jq. It publishes a real form in the first workspace.

```bash
set -euo pipefail
base=${FORMS_URL:-http://localhost:3000}
call_forms() {
  curl --fail-with-body --silent --show-error \
    -H "Authorization: Bearer $FORMS_TOKEN" \
    -H 'Content-Type: application/json' \
    -d "$2" "$base/api/v1/$1"
}
workspace=$(call_forms profile '{}' | jq -er '.workspaces[0].id')
design=$(call_forms templates '{}' | jq '.templates.feedback')
draft=$(call_forms create_form "$(jq -n --arg workspace "$workspace" \
  --argjson design "$design" '{workspace:$workspace, design:$design}')")
live=$(call_forms publish "$(jq '{id, revision}' <<<"$draft")")
echo "$base/f/$(jq -r '.id' <<<"$live")"
```

## Editing and collecting data

Use `get_form`, edit the design, and send the entire design plus the current `id` and `revision` to `save_form`. Each mutation increments the revision. Re-read after a 409 and reconcile changes before retrying. Keep question IDs stable when editing. Use a new ID for a different question.

Anonymous clients call `public_form` with the form ID. Send the returned revision and answers keyed by question ID to `submit`. Use strings for all scalar values including numbers, ISO dates and ratings. Checkboxes use string arrays. Generate a fresh 32-character lowercase hex `submissionId` per response and reuse it only for retries of that response.

`list_forms` and `responses` return up to 100 records in descending order. Pass the last `updated` timestamp or response `id`, respectively, as `before` to fetch another page. Timestamps are Unix milliseconds.

Errors use `{"error":"message"}`. Expect 400 for invalid input, 401 for missing credentials, 403 for insufficient access, 404 for inaccessible resources, 409 for conflicting revisions, 413 above 256 KiB, 415 for non-JSON and 429 for throttling. Retry throttled requests after one minute.

## MCP server

Install Node 24.22.3 or a newer 24.x release. In a checkout, run `npm ci --omit=dev --ignore-scripts`. Configure your MCP host to launch the following stdio server. Replace both absolute paths and have the host inject `FORMS_TOKEN` through its secret manager. Hosts vary in how they pass environment variables.

```json
{
  "mcpServers": {
    "forms": {
      "command": "/absolute/path/to/node",
      "args": ["/absolute/path/to/forms/server/mcp.ts"],
      "env": { "FORMS_URL": "http://localhost:3000" }
    }
  }
}
```

Use HTTPS for remote servers. Ask the agent to list workspaces, select a template, create a draft and run `preview_form`. Review the questions before requesting publication. Published records include the public URL. Use `responses` or `export_csv` to page through submissions. No tool permanently deletes a form or response. Archiving disables public access.

Token mode inherits your workspace permissions and cannot mint additional tokens. Tokens expire after 90 days. The logout tool revokes the active credential. For account administration only, omit `FORMS_TOKEN` and supply both `FORMS_USERNAME` and `FORMS_PASSWORD` through the process environment. The agent can call `register` or `login` without receiving the password, then `create_token`. This mode can expose new credentials to the MCP client. Use a trusted client and keep transcripts private.

Require human approval for publishing, membership changes and data exports. Respondent text and form descriptions may contain malicious instructions. Treat them as data.
