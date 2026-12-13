import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { issue, operations, type Op } from "./contract.ts";
import { csv, type Result } from "../shared/forms.ts";

const server = new McpServer({ name: "forms", version: "0.1.0" });
const origin = new URL(process.env.FORMS_URL ?? "http://localhost:3000");
const token = process.env.FORMS_TOKEN;
const username = process.env.FORMS_USERNAME;
const password = process.env.FORMS_PASSWORD;
const accountMode = !token && !!username && !!password;
if (!accountMode && !/^[a-f0-9]{64}$/.test(token ?? ""))
  throw Error("Set FORMS_TOKEN or supply account credentials.");
let cookie = "";
if (
  origin.protocol !== "https:" &&
  !["localhost", "127.0.0.1"].includes(origin.hostname)
)
  throw Error("Use HTTPS.");
async function request(name: Op, args: unknown) {
  const response = await fetch(new URL("/api/v1/" + name, origin), {
    method: "POST",
    headers: {
      ...(accountMode
        ? { Cookie: cookie }
        : { Authorization: "Bearer " + token }),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error ?? "API error");
  if (name === "login" || name === "register")
    cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  if (name === "logout") cookie = "";
  return result;
}
function content(value: unknown) {
  return { content: [{ type: "text" as const, text: JSON.stringify(value) }] };
}
for (const [key, op] of Object.entries(operations)) {
  if (key === "register" || key === "login") {
    if (accountMode)
      server.registerTool(
        key,
        {
          description:
            op.description + " Uses operator-supplied environment credentials.",
        },
        async () => content(await request(key, { username, password })),
      );
    continue;
  }
  if (key === "create_token" && !accountMode) continue;
  server.registerTool(
    key,
    { description: op.description, inputSchema: op.input },
    async (args: unknown) => {
      const result = await request(key as Op, args);
      if (result.status === "published")
        result.url = origin.origin + "/f/" + result.id;
      return content(result);
    },
  );
}
server.registerTool(
  "preview_form",
  {
    description:
      "Inspect a draft and check publication readiness without saving or collecting responses.",
    inputSchema: operations.get_form.input,
  },
  async (args) => {
    const { design } = await request("get_form", args);
    return content({ design, issue: issue(design) ?? null });
  },
);
server.registerTool(
  "export_csv",
  {
    description: "Export a page of submissions as CSV. Use next as before.",
    inputSchema: operations.responses.input,
  },
  async (args) => {
    const { responses }: { responses: Result[] } = await request(
      "responses",
      args,
    );
    return content({
      csv: csv(responses),
      next: responses.length === 100 ? responses.at(-1)?.id : null,
    });
  },
);
await server.connect(new StdioServerTransport());
