import { randomBytes, createHash, timingSafeEqual, scrypt } from "node:crypto";
import {
  templates,
  type Design,
  type Summary,
  type Result,
  type Profile,
} from "../shared/forms.ts";
import { issue, validate, type Input, type Op } from "./contract.ts";
import type { Database } from "./database.ts";

export function uid() {
  return randomBytes(16).toString("hex");
}
export function digest(s: string) {
  return createHash("sha256").update(s).digest("hex");
}
export class Failure extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
function requireValue<T>(value: T | undefined): T {
  if (!value) throw new Failure("Not found.", 404);
  return value;
}
let computing = 0;
async function derive(password: string, salt: string) {
  if (computing >= 3) throw new Failure("Busy. Try again shortly.", 429);
  computing++;
  try {
    return await new Promise<Buffer>((resolve, reject) =>
      scrypt(
        password,
        salt,
        64,
        { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 },
        (err, key) => (err ? reject(err) : resolve(key)),
      ),
    );
  } finally {
    computing--;
  }
}
type Stored = Summary & { workspace: string; design: string };
export function service(db: Database, user: string, credential: string) {
  const { run, one, all, transaction } = db;
  function audit(action: string, target: string) {
    run(
      "INSERT INTO activity(user,action,target,created) VALUES(?,?,?,?)",
      user,
      action,
      target,
      Date.now(),
    );
  }
  function access(ws: string, write = false) {
    const { role } = requireValue(
      one<{ role: string }>(
        "SELECT role FROM members WHERE user=? AND workspace=? AND role!='suspended'",
        user,
        ws,
      ),
    );
    if (write && role === "viewer")
      throw new Failure("Editor access required.", 403);
    return role;
  }
  function workspace(owner: string, name: string) {
    const id = uid();
    run("INSERT INTO workspaces VALUES(?,?)", id, name);
    run("INSERT INTO members VALUES(?,?,'owner')", id, owner);
    return { id };
  }
  function grant(owner: string, name: string | null) {
    const token = uid() + uid();
    const expires = Date.now() + (name ? 90 : 7) * 86400000;
    run(
      "INSERT INTO credentials VALUES(?,?,?,?,?)",
      uid(),
      owner,
      digest(token),
      name,
      expires,
    );
    return { token, expires };
  }
  function latest(ws: string) {
    const prev = one<{ t: number }>(
      "SELECT max(updated) t FROM forms WHERE workspace=?",
      ws,
    );
    return Math.max(Date.now(), (prev?.t ?? 0) + 1);
  }
  function get(id: string, write = false) {
    const row = requireValue(
      one<Stored>(
        "SELECT *, (SELECT count(*) FROM responses WHERE form=forms.id) count FROM forms WHERE id=? AND workspace IN (SELECT workspace FROM members WHERE user=? AND role!='suspended')",
        id,
        user,
      ),
    );
    access(row.workspace, write);
    return { ...row, design: JSON.parse(row.design) as Design };
  }
  function live(id: string) {
    const row = requireValue(
      one<{ design: string; revision: number }>(
        "SELECT p.design,p.revision FROM forms f JOIN publications p ON f.id=p.form AND p.revision=f.liveRevision WHERE f.id=? AND f.status='published'",
        id,
      ),
    );
    return { revision: row.revision, design: JSON.parse(row.design) as Design };
  }
  function change(
    action:
      "save_form" | "publish" | "archive_form" | "restore_form" | "close_form",
    { id, revision }: Input<"publish">,
    design?: Design,
  ) {
    return transaction(() => {
      const f = get(id, true);
      if (f.revision !== revision)
        throw new Failure("This form changed. Reload before editing.", 409);
      if ((action === "restore_form") !== (f.status === "archived"))
        throw new Failure("Invalid archive state.", 409);
      let status = f.status;
      const d = design ?? f.design;
      let liveRevision = f.liveRevision;
      if (action === "publish") {
        const error = issue(d);
        if (error) throw new Failure(error);
        status = "published";
        liveRevision = revision + 1;
        run(
          "INSERT INTO publications VALUES(?,?,?)",
          id,
          liveRevision,
          JSON.stringify(d),
        );
      } else if (action === "close_form") {
        if (status !== "published")
          throw new Failure("Form is not published.", 409);
        status = "closed";
      } else if (action === "archive_form") status = "archived";
      else if (action === "restore_form") {
        status = "draft";
        liveRevision = null;
      }
      run(
        "UPDATE forms SET title=?,theme=?,design=?,revision=revision+1,status=?,liveRevision=?,updated=? WHERE id=?",
        d.title,
        d.theme,
        JSON.stringify(d),
        status,
        liveRevision,
        latest(f.workspace),
        id,
      );
      audit(action, id);
      return get(id);
    });
  }
  return {
    async register({ username, password }) {
      if (process.env.DISABLE_REGISTRATION === "true")
        throw new Failure("Registration is disabled.", 403);
      const salt = uid();
      const hash = salt + ":" + (await derive(password, salt)).toString("hex");
      return transaction(() => {
        const owner = uid();
        if (
          !run(
            "INSERT OR IGNORE INTO users VALUES(?,?,?)",
            owner,
            username,
            hash,
          ).changes
        )
          throw new Failure("Username unavailable.", 409);
        workspace(owner, username + "’s workspace");
        return grant(owner, null);
      });
    },
    async login({ username, password }) {
      const row = one<{ id: string; hash: string }>(
        "SELECT id,hash FROM users WHERE username=?",
        username,
      );
      const [salt, hash] = row?.hash.split(":") ?? [uid(), ""];
      const key = await derive(password, salt);
      if (!row || !timingSafeEqual(key, Buffer.from(hash, "hex")))
        throw new Failure("Incorrect username or password.", 401);
      return grant(row.id, null);
    },
    logout() {
      run("DELETE FROM credentials WHERE id=?", credential);
      return { ok: true };
    },
    profile(): Profile {
      return {
        username: requireValue(
          one<{ username: string }>(
            "SELECT username FROM users WHERE id=?",
            user,
          ),
        ).username,
        workspaces: all(
          "SELECT w.*,role FROM workspaces w JOIN members m ON w.id=m.workspace WHERE user=? AND role!='suspended' ORDER BY w.rowid",
          user,
        ),
      };
    },
    create_workspace({ name }) {
      return transaction(() => workspace(user, name));
    },
    members({ workspace: ws }) {
      access(ws);
      return {
        members: all<{ username: string; role: string }>(
          "SELECT username,role FROM members JOIN users ON user=users.id WHERE workspace=?",
          ws,
        ),
      };
    },
    set_member({ workspace: ws, username, role }) {
      if (access(ws) !== "owner")
        throw new Failure("Owner access required.", 403);
      const member = one<{ id: string }>(
        "SELECT id FROM users WHERE username=?",
        username,
      );
      if (!member) throw new Failure("No account with that username.", 404);
      if (member.id === user)
        throw new Failure("Owner access cannot be changed.");
      return transaction(() => {
        run(
          "INSERT INTO members VALUES(?,?,?) ON CONFLICT(workspace,user) DO UPDATE SET role=excluded.role",
          ws,
          member.id,
          role,
        );
        audit("set_member:" + role, ws + ":" + member.id);
        return { ok: true };
      });
    },
    tokens() {
      return {
        tokens: all<{ name: string; id: string; expires: number }>(
          "SELECT name,id,expires FROM credentials WHERE user=? AND name IS NOT NULL AND expires>?",
          user,
          Date.now(),
        ),
      };
    },
    create_token({ name }) {
      return transaction(() => {
        audit("create_token", user);
        return grant(user, name);
      });
    },
    revoke_token({ id }) {
      run(
        "DELETE FROM credentials WHERE user=? AND id=? AND name IS NOT NULL",
        user,
        id,
      );
      return { ok: true };
    },
    templates() {
      return {
        templates: Object.fromEntries(
          Object.entries(templates).map(([k, make]) => [k, make()]),
        ),
      };
    },
    list_forms({ workspace: ws, before = Number.MAX_SAFE_INTEGER }) {
      access(ws);
      return {
        forms: all<Summary>(
          "SELECT id,title,status,theme,updated,revision,liveRevision,(SELECT count(*) FROM responses WHERE form=forms.id) count FROM forms WHERE workspace=? AND updated<? ORDER BY updated DESC LIMIT 100",
          ws,
          before,
        ),
      };
    },
    create_form({ workspace: ws, design = templates.blank() }) {
      access(ws, true);
      const id = uid();
      return transaction(() => {
        run(
          "INSERT INTO forms(id,workspace,title,theme,design,updated) VALUES(?,?,?,?,?,?)",
          id,
          ws,
          design.title,
          design.theme,
          JSON.stringify(design),
          latest(ws),
        );
        audit("create_form", id);
        return get(id);
      });
    },
    get_form: ({ id }) => get(id),
    save_form: (args) => change("save_form", args, args.design),
    publish: (args) => change("publish", args),
    close_form: (args) => change("close_form", args),
    archive_form: (args) => change("archive_form", args),
    restore_form: (args) => change("restore_form", args),
    responses({ id, before = Number.MAX_SAFE_INTEGER }) {
      get(id);
      const rows = all<{
        id: number;
        created: number;
        revision: number;
        answers: string;
        design: string;
      }>(
        "SELECT r.id,r.created,r.revision,r.answers,p.design FROM responses r JOIN publications p USING(form,revision) WHERE form=? AND r.id<? ORDER BY r.id DESC LIMIT 100",
        id,
        before,
      );
      return {
        responses: rows.map((r): Result => ({
          id: r.id,
          created: r.created,
          revision: r.revision,
          answers: JSON.parse(r.answers),
          labels: Object.fromEntries(
            (JSON.parse(r.design) as Design).fields.map((f) => [f.id, f.label]),
          ),
        })),
      };
    },
    public_form: ({ id }) => live(id),
    submit({ id, revision, answers, submissionId }) {
      return transaction(() => {
        const current = live(id);
        if (revision !== current.revision)
          throw new Failure(
            "Form changed. Reload to see the new questions.",
            409,
          );
        const error = validate(current.design, answers);
        if (error) throw new Failure(error);
        run(
          "INSERT INTO responses(form,revision,request,answers,created) VALUES(?,?,?,?,?) ON CONFLICT(form,request) DO NOTHING",
          id,
          revision,
          submissionId,
          JSON.stringify(answers),
          Date.now(),
        );
        return { ok: true };
      });
    },
  } satisfies { [K in Op]: (args: Input<K>) => unknown };
}
export type Output<K extends Op> = K extends "register" | "login"
  ? { ok: boolean }
  : Awaited<ReturnType<ReturnType<typeof service>[K]>>;
