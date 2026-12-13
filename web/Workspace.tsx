import { useEffect, useState } from "react";
import {
  Archive,
  ArrowRight,
  Plus,
  Users,
  LogOut,
  FileText,
  Search,
  BarChart3,
  BookOpen,
  Copy,
} from "lucide-react";
import type { Profile, Summary } from "../shared/forms";
import { templates } from "../shared/forms";
import { api, message } from "./api";
import { Brand, ErrorNote, Modal } from "./ui";
import { Templates } from "./Landing";
import Editor from "./Editor";
import Settings from "./Settings";
import "./workspace.css";

const path = location.pathname;
const query = new URLSearchParams(location.search);
function Auth() {
  const login = path === "/login";
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="auth sky stack">
      <Brand />
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const data = new FormData(e.currentTarget);
          try {
            await api(login ? "login" : "register", {
              username: String(data.get("username")),
              password: String(data.get("password")),
            });
            location.assign("/app" + location.search);
          } catch (err) {
            setError(message(err));
            setBusy(false);
          }
        }}
      >
        <h1>{login ? "Welcome back" : "Create your account"}</h1>
        <label>
          Username
          <input
            name="username"
            required
            autoComplete="username"
            minLength={3}
            maxLength={40}
            pattern="[a-zA-Z0-9_\-]+"
            placeholder="Your username"
          />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={12}
            maxLength={256}
            placeholder="At least 12 characters"
            autoComplete={login ? "current-password" : "new-password"}
          />
        </label>
        <ErrorNote error={error} />
        <button disabled={busy}>
          {login ? "Sign in" : "Create account"}
          <ArrowRight />
        </button>
        <a href={(login ? "/signup" : "/login") + location.search}>
          {login ? "Create an account" : "Already registered? Sign in"}
        </a>
      </form>
      <img className="landscape" src="/hills.webp" alt="" />
    </main>
  );
}
export default function Workspace() {
  const [profile, setProfile] = useState<Profile>(),
    [error, setError] = useState("");
  useEffect(() => {
    api("profile", {})
      .then((p) => {
        if (path === "/login" || path === "/signup")
          location.replace("/app" + location.search);
        else setProfile(p);
      })
      .catch((e) => {
        if (path !== "/login" && path !== "/signup") {
          if (message(e) === "Sign in to continue.")
            location.replace("/login" + location.search);
          else setError(message(e));
        }
      });
  }, []);
  if (path === "/login" || path === "/signup") return <Auth />;
  if (!profile)
    return <main className="public">{error || "Loading workspace…"}</main>;
  if (path.startsWith("/app/forms/"))
    return <Editor id={path.slice(11)} profile={profile} />;
  return <Dashboard profile={profile} />;
}

function Dashboard({ profile }: { profile: Profile }) {
  const ws =
    profile.workspaces.find((w) => w.id === query.get("ws")) ??
    profile.workspaces[0];
  const workspace = ws.id;
  const canEdit = ws.role !== "viewer";
  const template = query.get("template") ?? "";
  const [modal, show] = useState(
    canEdit && Object.hasOwn(templates, template) ? "create" : "",
  );
  const [forms, setForms] = useState<Summary[]>(),
    [error, setError] = useState(""),
    [search, filter] = useState(""),
    [archive, setArchive] = useState(false),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    async function load() {
      let before: number | undefined;
      const rows: Summary[] = [];
      do {
        const { forms: page } = await api("list_forms", { workspace, before });
        rows.push(...page);
        before = page.length === 100 ? page.at(-1)?.updated : undefined;
      } while (before && active);
      if (active) setForms(rows);
    }
    load().catch((e) => setError(message(e)));
    return () => {
      active = false;
    };
  }, [workspace]);
  const rows = forms?.filter(
    (f) =>
      (f.status === "archived") === archive &&
      f.title.toLowerCase().includes(search.toLowerCase()),
  );
  async function create(key: string) {
    if (busy) return;
    setBusy(true);
    try {
      const form = await api("create_form", {
        workspace,
        design: templates[key](),
      });
      location.assign("/app/forms/" + form.id);
    } catch (e) {
      setError(message(e));
      show("");
      setBusy(false);
    }
  }
  return (
    <div className="workspace">
      <header className="bar between">
        <div className="row">
          <Brand />
          <select
            aria-label="Workspace"
            value={workspace}
            onChange={(e) =>
              e.target.value === "new"
                ? show("workspace")
                : location.assign("/app?ws=" + e.target.value)
            }
          >
            {profile.workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
            <option value="new">+ New workspace</option>
          </select>
        </div>
        <div className="row">
          <a className="icon" aria-label="Documentation" href="/docs">
            <BookOpen size={19} />
          </a>
          <button className="secondary" onClick={() => show("settings")}>
            <Users />
            Team &amp; API
          </button>
          <button
            className="icon"
            aria-label="Sign out"
            onClick={async () => {
              await api("logout", {});
              location.assign("/");
            }}
          >
            <LogOut />
          </button>
        </div>
      </header>
      <main className="library stack">
        <div className="between">
          <div>
            <p>{ws.name}</p>
            <h1>{archive ? "Archive" : "All forms"}</h1>
          </div>
          {canEdit && (
            <button onClick={() => show("create")}>
              <Plus />
              New form
            </button>
          )}
        </div>
        <div className="between">
          <div className="row tabs">
            <button aria-pressed={!archive} onClick={() => setArchive(false)}>
              <FileText />
              Active
            </button>
            <button aria-pressed={archive} onClick={() => setArchive(true)}>
              <Archive />
              Archived
            </button>
          </div>
          <div className="row search">
            <Search size={17} />
            <input
              aria-label="Search forms"
              placeholder="Search forms"
              type="search"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
          </div>
        </div>
        <ErrorNote error={error} />
        {!rows ? (
          <p role="status">Loading forms…</p>
        ) : rows.length ? (
          <div className="panel">
            {rows.map((f) => (
              <a key={f.id} className="formrow" href={"/app/forms/" + f.id}>
                <div className={"swatch " + f.theme}>
                  {f.theme === "plain" ? (
                    <FileText />
                  ) : (
                    <img src={"/" + f.theme + ".webp"} alt="" />
                  )}
                </div>
                <div>
                  <h3>{f.title}</h3>
                  <small>
                    Updated {new Date(f.updated).toLocaleDateString()}
                  </small>
                </div>
                <span className={"badge " + f.status}>{f.status}</span>
                <span className="row">
                  <BarChart3 size={17} />
                  {f.count} <span>responses</span>
                </span>
                <ArrowRight size={17} />
              </a>
            ))}
          </div>
        ) : (
          <section className="panel empty stack">
            <FileText size={32} />
            <h2>
              {search
                ? "No matching forms"
                : archive
                  ? "No archived forms"
                  : "No forms yet"}
            </h2>
            {canEdit && !archive && !search && (
              <button onClick={() => create("blank")}>
                <Plus />
                Start from scratch
              </button>
            )}
          </section>
        )}
        {!archive && canEdit && (
          <>
            <h2>Start with a template</h2>
            <Templates choose={create} />
          </>
        )}
      </main>
      {modal === "create" && (
        <Modal title="New form" close={() => show("")}>
          <div className="stack">
            <button disabled={busy} onClick={() => create("blank")}>
              <Plus />
              Start from scratch
            </button>
            {Object.hasOwn(templates, template) && (
              <button
                disabled={busy}
                className="secondary"
                onClick={() => create(template)}
              >
                <Copy />
                Use {templates[template]().title}
              </button>
            )}
            <Templates choose={create} />
          </div>
        </Modal>
      )}
      {modal === "workspace" && (
        <Modal title="New workspace" close={() => show("")}>
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const { id } = await api("create_workspace", {
                  name: String(new FormData(e.currentTarget).get("name")),
                });
                location.assign("/app?ws=" + id);
              } catch (e) {
                setError(message(e));
                show("");
              }
            }}
          >
            <label>
              Name
              <input name="name" required maxLength={80} />
            </label>
            <button>Create workspace</button>
          </form>
        </Modal>
      )}
      {modal === "settings" && <Settings ws={ws} close={() => show("")} />}
    </div>
  );
}
