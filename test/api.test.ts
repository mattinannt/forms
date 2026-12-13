import { test } from "node:test";
import assert from "node:assert/strict";
import { serve } from "@hono/node-server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { database } from "../server/database.ts";
import { application } from "../server/http.ts";
import { uid } from "../server/service.ts";
import { templates } from "../shared/forms.ts";
import { operations, outputs, type Op } from "../server/contract.ts";

const origin = "http://localhost:3000";
function fixture() {
  const db = database(":memory:");
  const app = application(db, origin);
  async function call(
    op: string,
    input: unknown = {},
    credential = "",
    status = 200,
    site = origin,
  ) {
    const headers = new Headers({
      "Content-Type": "application/json",
      origin: site,
    });
    if (credential)
      headers.set(
        credential.startsWith("Bearer ") ? "Authorization" : "Cookie",
        credential,
      );
    const r = await app.request("/api/v1/" + op, {
      method: "POST",
      headers,
      body: JSON.stringify(input),
    });
    const result = await r.json();
    assert.equal(r.status, status, op + " " + result.error);
    if (status === 200) outputs[op as Op].parse(result);
    return { ...result, cookie: r.headers.get("set-cookie")?.split(";")[0] };
  }
  async function register(username: string) {
    const { cookie } = await call("register", {
      username,
      password: "long enough " + username,
    });
    const { workspaces } = await call("profile", {}, cookie);
    return { cookie, workspace: workspaces[0].id };
  }
  return { app, db, call, register };
}
test("account, origin policy, session and token lifetime", async (t) => {
  const { db, call, register } = fixture();
  t.after(db.close);
  const { cookie } = await register("one");
  await call("profile", {}, cookie, 403, "https://other.invalid");
  await call("logout", {}, cookie);
  await call("profile", {}, cookie, 401);
  await call(
    "login",
    { username: "one", password: "invalid password" },
    "",
    401,
  );
  const auth = await call("login", {
    username: "one",
    password: "long enough one",
  });
  const { token } = await call("create_token", { name: "MCP" }, auth.cookie);
  await call("create_token", { name: "child" }, "Bearer " + token, 403);
  await call("profile", {}, "Bearer " + token);
  const { tokens } = await call("tokens", {}, auth.cookie);
  await call("revoke_token", { id: tokens[0].id }, auth.cookie);
  await call("profile", {}, "Bearer " + token, 401);
  db.run("UPDATE credentials SET expires=0");
  await call("profile", {}, auth.cookie, 401);
});
test("isolate tenants, enforce roles and immediately suspend access", async (t) => {
  const { db, call, register } = fixture();
  t.after(db.close);
  const { cookie, workspace } = await register("owner");
  const other = (await register("colleague")).cookie;
  const { id, revision } = await call("create_form", { workspace }, cookie);
  for (const op of ["get_form", "responses"])
    await call(op, { id }, other, 404);
  await call("list_forms", { workspace }, other, 404);
  await call("create_form", { workspace }, other, 404);
  const set = (role: string) =>
    call("set_member", { workspace, role, username: "colleague" }, cookie);
  await set("viewer");
  await call("get_form", { id }, other);
  await call(
    "save_form",
    { id, revision, design: templates.contact() },
    other,
    403,
  );
  await set("editor");
  await call("save_form", { id, revision, design: templates.contact() }, other);
  await call(
    "set_member",
    { workspace, role: "viewer", username: "owner" },
    other,
    403,
  );
  await set("suspended");
  await call("responses", { id }, other, 404);
});
test("immutable publications, optimistic writes, idempotency, history and archive", async (t) => {
  const { db, call, register } = fixture();
  t.after(db.close);
  const { cookie, workspace } = await register("author");
  const design = templates.team();
  const { id, revision } = await call(
    "create_form",
    { workspace, design },
    cookie,
  );
  await call("public_form", { id }, "", 404);
  const live = await call("publish", { id, revision }, cookie);
  await call("publish", { id, revision }, cookie, 409);
  const payload = {
    id,
    revision: live.revision,
    submissionId: uid(),
    answers: { [design.fields[0].id]: "4" },
  };
  await call("submit", { ...payload, answers: {} }, "", 400);
  await call("submit", payload);
  await call("submit", payload);
  const next = await call(
    "save_form",
    { id, revision: live.revision, design: templates.contact() },
    cookie,
  );
  assert.equal(next.count, 1);
  assert.equal((await call("public_form", { id })).design.title, design.title);
  const newer = await call("publish", { id, revision: next.revision }, cookie);
  await call("submit", payload, "", 409);
  const closed = await call(
    "close_form",
    { id, revision: newer.revision },
    cookie,
  );
  await call("public_form", { id }, "", 404);
  const archived = await call(
    "archive_form",
    { id, revision: closed.revision },
    cookie,
  );
  await call("publish", { id, revision: archived.revision }, cookie, 409);
  await call("restore_form", { id, revision: archived.revision }, cookie);
  const { responses } = await call("responses", { id }, cookie);
  assert.equal(
    responses[0].labels[design.fields[0].id],
    design.fields[0].label,
  );
});
test("stdio MCP exposes business operations and runs against the real HTTP API", async (t) => {
  const { app, db, call, register } = fixture();
  const { cookie, workspace } = await register("agent");
  const { token } = await call("create_token", { name: "agent" }, cookie);
  const http = serve({ fetch: app.fetch, port: 0, hostname: "127.0.0.1" });
  await new Promise((resolve) => http.once("listening", resolve));
  const address = http.address();
  assert.ok(address && typeof address !== "string");
  const client = new Client({ name: "test", version: "1" });
  t.after(async () => {
    await client.close();
    http.close();
    db.close();
  });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["server/mcp.ts"],
      env: {
        FORMS_URL: "http://127.0.0.1:" + address.port,
        FORMS_TOKEN: token,
      },
    }),
  );
  const names = (await client.listTools()).tools.map((t) => t.name);
  assert.deepEqual(
    names.sort(),
    [
      ...Object.keys(operations).filter(
        (k) => !["login", "register", "create_token"].includes(k),
      ),
      "preview_form",
      "export_csv",
    ].sort(),
  );
  assert.equal(
    names.some((n) => n.includes("delete")),
    false,
  );
  const result = await client.callTool({
    name: "create_form",
    arguments: { workspace, design: templates.feedback() },
  });
  assert.ok(!result.isError, JSON.stringify(result.content));
  assert.equal(
    (await call("list_forms", { workspace }, cookie)).forms[0].title,
    "Product feedback",
  );
});

test("operator-enabled MCP account mode supports sign-up, login and token management", async (t) => {
  const db = database(":memory:");
  const http = serve({
    fetch: application(db, origin).fetch,
    port: 0,
    hostname: "127.0.0.1",
  });
  await new Promise((resolve) => http.once("listening", resolve));
  const address = http.address();
  assert.ok(address && typeof address !== "string");
  const client = new Client({ name: "account", version: "1" });
  t.after(async () => {
    await client.close();
    http.close();
    db.close();
  });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: ["server/mcp.ts"],
      env: {
        FORMS_URL: "http://127.0.0.1:" + address.port,
        FORMS_USERNAME: "account",
        FORMS_PASSWORD: uid(),
      },
    }),
  );
  for (const name of ["register", "logout", "login", "create_token"]) {
    const result = await client.callTool({
      name,
      arguments: name === "create_token" ? { name: "new" } : {},
    });
    assert.ok(!result.isError, name);
  }
});
