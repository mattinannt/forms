import { useEffect, useState } from "react";
import type { Profile } from "../shared/forms";
import { ErrorNote, Modal } from "./ui";
import { api, message } from "./api";
export default function Settings({
  ws,
  close,
}: {
  ws: Profile["workspaces"][number];
  close: () => void;
}) {
  const workspace = ws.id;
  const [members, setMembers] = useState<{ username: string; role: string }[]>(
      [],
    ),
    [tokens, setTokens] = useState<
      { id: string; name: string; expires: number }[]
    >([]);
  const [error, setError] = useState(""),
    [secret, setSecret] = useState("");
  useEffect(() => {
    Promise.all([api("members", { workspace }), api("tokens", {})])
      .then(([a, b]) => {
        setMembers(a.members);
        setTokens(b.tokens);
      })
      .catch((e) => setError(message(e)));
  }, [workspace]);
  async function assign(username: string, role: string) {
    try {
      await api("set_member", {
        workspace,
        username,
        role: role as "editor" | "viewer" | "suspended",
      });
      setMembers((await api("members", { workspace })).members);
      setError("");
    } catch (e) {
      setError(message(e));
    }
  }
  return (
    <Modal title="Team & API" close={close}>
      <div className="stack">
        <h3>{ws.name}</h3>
        {members.map((m) => (
          <div className="between" key={m.username}>
            {m.username}
            {ws.role === "owner" && m.role !== "owner" ? (
              <select
                aria-label={"Role for " + m.username}
                value={m.role}
                onChange={(e) => assign(m.username, e.target.value)}
              >
                <option value="viewer">Viewer</option>
                <option value="editor">Editor</option>
                <option value="suspended">Suspended</option>
              </select>
            ) : (
              m.role
            )}
          </div>
        ))}
        {ws.role === "owner" && (
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              void assign(
                String(data.get("username")),
                String(data.get("role")),
              );
            }}
          >
            <input
              required
              name="username"
              aria-label="Existing username"
              placeholder="Existing username"
            />
            <select name="role" aria-label="Role">
              <option value="viewer">Viewer</option>
              <option value="editor">Editor</option>
            </select>
            <button>Add</button>
          </form>
        )}
        <ErrorNote error={error} />
        <div>
          <h3>Personal API tokens</h3>
          <p>
            Tokens inherit your access across all workspaces for 90 days.{" "}
            <a href="/docs">API &amp; MCP docs</a>
          </p>
        </div>
        {tokens.map((t) => (
          <div className="between" key={t.id}>
            {t.name} · Expires {new Date(t.expires).toLocaleDateString()}
            <button
              className="secondary"
              onClick={async () => {
                try {
                  await api("revoke_token", { id: t.id });
                  setSecret("");
                  setTokens(tokens.filter((x) => x.id !== t.id));
                } catch (e) {
                  setError(message(e));
                }
              }}
            >
              Revoke
            </button>
          </div>
        ))}
        <form
          className="row"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const { token } = await api("create_token", {
                name: String(new FormData(e.currentTarget).get("name")),
              });
              setSecret(token);
              setTokens((await api("tokens", {})).tokens);
            } catch (e) {
              setError(message(e));
            }
          }}
        >
          <input
            aria-label="Token name"
            name="name"
            required
            placeholder="Token name"
            maxLength={80}
          />
          <button>Generate token</button>
        </form>
        {secret && (
          <label>
            Copy now. This token is only shown once.
            <input readOnly value={secret} onFocus={(e) => e.target.select()} />
          </label>
        )}
      </div>
    </Modal>
  );
}
