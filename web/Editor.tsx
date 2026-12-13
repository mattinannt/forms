import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Plus,
  Copy,
  X,
  Eye,
  Send,
  Link2,
  Download,
} from "lucide-react";
import {
  type Design,
  type Field,
  type FormRecord,
  type Profile,
  type Result,
  fieldTypes,
  field,
  choices,
  csv,
} from "../shared/forms";
import { api, message } from "./api";
import { Modal, ErrorNote } from "./ui";
import { Survey } from "./Response";

function Responses({ id }: { id: string }) {
  const [rows, setRows] = useState<Result[]>([]),
    [more, setMore] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(true);
  useEffect(() => {
    api("responses", { id })
      .then(({ responses }) => {
        setRows(responses);
        setMore(responses.length === 100);
      })
      .catch((e) => setError(message(e)))
      .finally(() => setBusy(false));
  }, [id]);
  async function fetchMore(download = false) {
    setBusy(true);
    try {
      const list = rows.slice();
      let next = more;
      while (next) {
        const page = await api("responses", { id, before: list.at(-1)?.id });
        list.push(...page.responses);
        next = page.responses.length === 100;
        if (!download) break;
      }
      if (download) {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(
          new Blob([csv(list)], { type: "text/csv;charset=utf-8" }),
        );
        link.download = "responses-" + id + ".csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      } else {
        setRows(list);
        setMore(next);
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="stack">
      <div className="between">
        <h2>Responses</h2>
        <button
          className="secondary"
          disabled={!rows.length || busy}
          onClick={() => fetchMore(true)}
        >
          <Download />
          Export CSV
        </button>
      </div>
      <ErrorNote error={error} />
      {!rows.length && !busy && <p>No responses yet.</p>}
      {rows.map((r) => (
        <details key={r.id} className="panel block">
          <summary>
            #{r.id} · {new Date(r.created).toLocaleString()}
          </summary>
          {Object.entries(r.labels).map(([k, label]) => (
            <div key={k}>
              <h3>{label}</h3>
              <p>
                {Array.isArray(r.answers[k])
                  ? r.answers[k].join(", ")
                  : r.answers[k] || "—"}
              </p>
            </div>
          ))}
        </details>
      ))}
      {more && (
        <button disabled={busy} onClick={() => fetchMore()}>
          Load more
        </button>
      )}
    </div>
  );
}
function Questions({
  design,
  update,
}: {
  design: Design;
  update: (d: Design) => void;
}) {
  const fields = design.fields;
  function patch(changes: Partial<Design>) {
    update({ ...design, ...changes });
  }
  function edit(i: number, changes: Partial<Field>) {
    patch({
      fields: fields.map((f, j) => (i === j ? { ...f, ...changes } : f)),
    });
  }
  function move(i: number, offset: number) {
    const list = fields.slice();
    list.splice(i + offset, 0, ...list.splice(i, 1));
    patch({ fields: list });
  }
  return (
    <>
      <div className="panel block stack">
        <label>
          Form title
          <input
            value={design.title}
            maxLength={150}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </label>
        <label>
          Description
          <textarea
            value={design.description}
            maxLength={2000}
            onChange={(e) => patch({ description: e.target.value })}
          />
        </label>
        <label>
          Cover
          <select
            value={design.theme}
            onChange={(e) =>
              patch({ theme: e.target.value as Design["theme"] })
            }
          >
            {["meadow", "dusk", "coast", "plain"].map((key) => (
              <option key={key} value={key}>
                {key[0].toUpperCase() + key.slice(1)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {fields.map((f, i) => (
        <div className="panel block stack" key={f.id}>
          <div className="between">
            <h3>Question {i + 1}</h3>
            <div className="row tools">
              <button
                className="icon"
                aria-label="Move up"
                disabled={!i}
                onClick={() => move(i, -1)}
              >
                <ArrowUp />
              </button>
              <button
                className="icon"
                aria-label="Move down"
                disabled={i === fields.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown />
              </button>
              <button
                className="icon"
                aria-label="Duplicate question"
                disabled={fields.length === 100}
                onClick={() =>
                  patch({
                    fields: fields.toSpliced(i + 1, 0, {
                      ...f,
                      id: field().id,
                    }),
                  })
                }
              >
                <Copy />
              </button>
              <button
                className="icon"
                aria-label="Remove question"
                disabled={fields.length === 1}
                onClick={() => patch({ fields: fields.toSpliced(i, 1) })}
              >
                <X />
              </button>
            </div>
          </div>
          <label>
            Question text
            <input
              value={f.label}
              maxLength={300}
              placeholder="Ask a question"
              onChange={(e) => edit(i, { label: e.target.value })}
            />
          </label>
          <div className="between">
            <select
              aria-label="Question type"
              value={f.type}
              onChange={(e) => {
                const type = e.target.value as Field["type"];
                edit(i, {
                  type,
                  options: choices(type)
                    ? f.options.length
                      ? f.options
                      : ["Option 1", "Option 2"]
                    : [],
                });
              }}
            >
              {Object.entries(fieldTypes).map(([type, name]) => (
                <option key={type} value={type}>
                  {name}
                </option>
              ))}
            </select>
            <label className="row">
              <input
                type="checkbox"
                checked={f.required}
                onChange={(e) => edit(i, { required: e.target.checked })}
              />
              Required
            </label>
          </div>
          {choices(f.type) && (
            <label>
              Options (one per line)
              <textarea
                rows={4}
                value={f.options.join("\n")}
                onChange={(e) =>
                  edit(i, { options: e.target.value.split("\n") })
                }
              />
            </label>
          )}
        </div>
      ))}
      <button
        className="secondary"
        disabled={fields.length >= 100}
        onClick={() => patch({ fields: [...fields, field()] })}
      >
        <Plus />
        Add question
      </button>
      <label className="panel block">
        Confirmation message
        <input
          value={design.confirmation}
          maxLength={500}
          onChange={(e) => patch({ confirmation: e.target.value })}
        />
      </label>
    </>
  );
}
export default function Editor({
  id,
  profile,
}: {
  id: string;
  profile: Profile;
}) {
  const [form, setForm] = useState<FormRecord>(),
    [draft, setDraft] = useState<Design>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [tab, setTab] = useState("Build"),
    [share, setShare] = useState(false),
    [copied, setCopied] = useState(false);
  const dirty = draft !== form?.design;
  useEffect(() => {
    api("get_form", { id })
      .then((f) => {
        setForm(f);
        setDraft(f.design);
      })
      .catch((e) => setError(message(e)));
  }, [id]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  if (!form || !draft)
    return (
      <main className="public">
        <a href="/app">All forms</a>
        <p>{error || "Loading…"}</p>
      </main>
    );
  const archived = form.status === "archived",
    live = form.status === "published";
  const canWrite = profile.workspaces.some(
    (w) => w.id === form.workspace && w.role !== "viewer",
  );
  const edit = canWrite && !archived;
  const url = location.origin + "/f/" + id;
  async function act(
    action:
      "publish" | "save_form" | "archive_form" | "restore_form" | "close_form",
  ) {
    if (!form || !draft || busy) return;
    setBusy(true);
    setError("");
    try {
      let saved = form;
      if (dirty) {
        saved = await api("save_form", {
          id,
          revision: form.revision,
          design: draft,
        });
        setForm(saved);
        setDraft(saved.design);
      }
      if (action !== "save_form") {
        const f = await api(action, { id, revision: saved.revision });
        setForm(f);
        setDraft(f.design);
        if (action === "publish") {
          setCopied(false);
          setShare(true);
        }
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="workspace">
      <header className="bar between">
        <a href={"/app?ws=" + form.workspace}>
          <ArrowLeft size={18} />
          All forms
        </a>
        <div className="row">
          <span className={"badge " + form.status}>{form.status}</span>
          {live && (
            <button className="secondary" onClick={() => setShare(true)}>
              <Link2 />
              Share
            </button>
          )}
          {edit && (
            <>
              <button
                className="secondary"
                disabled={!dirty || busy}
                onClick={() => act("save_form")}
              >
                {dirty ? "Save draft" : "Saved"}
              </button>
              <button disabled={busy} onClick={() => act("publish")}>
                <Send />
                Publish
              </button>
            </>
          )}
        </div>
      </header>
      <main
        className={
          "editor stack " + (edit && tab === "Build" ? "building" : "")
        }
      >
        <div className="row tabs">
          {["Build", "Preview", "Responses"].map((t) => (
            <button
              key={t}
              onClick={() => {
                setTab(t);
                if (t === "Responses")
                  api("get_form", { id })
                    .then((f) =>
                      setForm((current) =>
                        current ? { ...current, count: f.count } : current,
                      ),
                    )
                    .catch((e) => setError(message(e)));
              }}
              aria-pressed={tab === t}
            >
              {t === "Preview" && <Eye />}
              {t === "Responses" ? t + " (" + form.count + ")" : t}
            </button>
          ))}
        </div>
        <ErrorNote error={error} />
        {live && (dirty || form.liveRevision !== form.revision) && (
          <p>Publish to update the live form.</p>
        )}
        {tab === "Responses" ? (
          <Responses id={id} />
        ) : tab === "Preview" || !edit ? (
          <Survey design={draft} />
        ) : (
          <div className="studio">
            <fieldset disabled={busy} className="stack">
              <Questions design={draft} update={setDraft} />
            </fieldset>
            <aside className="stack">
              <h3>Live preview</h3>
              <Survey design={draft} />
            </aside>
          </div>
        )}
        {tab === "Build" && canWrite && (
          <div className="between">
            {live && (
              <button
                className="secondary"
                disabled={busy || dirty}
                onClick={() => act("close_form")}
              >
                Close form
              </button>
            )}
            <button
              disabled={busy || dirty}
              className="secondary"
              onClick={() => act(archived ? "restore_form" : "archive_form")}
            >
              {archived ? "Restore form" : "Archive form"}
            </button>
          </div>
        )}
      </main>
      {share && (
        <Modal title="Your form is live" close={() => setShare(false)}>
          <div className="stack">
            <label>
              Anyone with this link can respond
              <input readOnly value={url} onFocus={(e) => e.target.select()} />
            </label>
            <div className="row">
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    setCopied(true);
                  } catch {
                    setError("Select the link and copy it manually.");
                    setShare(false);
                  }
                }}
              >
                <Copy />
                {copied ? "Copied" : "Copy link"}
              </button>
              <a
                className="btn secondary"
                href={url}
                target="_blank"
                rel="noreferrer"
              >
                Open form
              </a>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
