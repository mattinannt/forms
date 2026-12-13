import { useEffect, useState } from "react";
import { ArrowRight, Check, RotateCcw } from "lucide-react";
import { api, message } from "./api";
import { Brand, ErrorNote, repo } from "./ui";
import { type Answers, type Design, type Field } from "../shared/forms";

const feelings = ["Very unhappy", "Unhappy", "Neutral", "Happy", "Very happy"];
function Face({ i }: { i: number }) {
  return (
    <svg viewBox="0 0 40 40" width="39" height="39" aria-hidden="true">
      <circle
        cx="20"
        cy="20"
        r="19"
        fill={["#ff9086", "#ffb578", "#ffda64", "#bcdf78", "#69d5a5"][i]}
      />
      <g fill="none" stroke="#262c24" strokeLinecap="round" strokeWidth="2.3">
        {i === 4 ? (
          <path d="M10 18q3-6 6 0m8 0q3-6 6 0" />
        ) : (
          <path d="M13 15v2.8M27 15v2.8" />
        )}
        <path
          d={
            [
              "M12 29q8-11 16 0",
              "M14 27q6-5 12 0",
              "M14 26h12",
              "M13 24q7 8 14 0",
              "M12 23q8 12 16 0",
            ][i]
          }
        />
      </g>
    </svg>
  );
}
function Question({ f, demo }: { f: Field; demo: boolean }) {
  const title = (
    <>
      {f.label || "Untitled question"}
      {f.required && <span className="required"> *</span>}
    </>
  );
  const common = { id: f.id, name: f.id, required: f.required };
  if (["rating", "single", "multi"].includes(f.type)) {
    const rating = f.type === "rating";
    return (
      <fieldset>
        <legend>{title}</legend>
        <div className={rating ? "faces" : "stack compact"}>
          {(rating ? feelings : f.options).map((s, i) => (
            <label key={i} className={rating ? "face" : "row"}>
              <input
                type={f.type === "multi" ? "checkbox" : "radio"}
                name={f.id}
                value={rating ? i + 1 : s}
                required={f.required && f.type !== "multi"}
                aria-label={rating ? s : undefined}
              />
              {rating ? <Face i={i} /> : s}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  return (
    <div>
      <label htmlFor={f.id}>{title}</label>
      {f.type === "long" ? (
        <textarea
          {...common}
          rows={demo ? 2 : 4}
          maxLength={10000}
          placeholder={demo ? "Share your thoughts..." : "Your answer"}
        />
      ) : f.type === "select" ? (
        <select {...common}>
          <option value="">Select an option</option>
          {f.options.map((s, i) => (
            <option key={i}>{s}</option>
          ))}
        </select>
      ) : (
        <input
          {...common}
          type={f.type}
          step={f.type === "number" ? "any" : undefined}
          maxLength={500}
          placeholder="Your answer"
        />
      )}
    </div>
  );
}
export function Survey({
  design: d,
  demo = false,
  send,
}: {
  design: Design;
  demo?: boolean;
  send?: (a: Answers) => Promise<unknown>;
}) {
  const [done, setDone] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <section className={"survey panel " + (demo ? "demo" : "")}>
      {d.theme !== "plain" && (
        <img className="cover" src={"/" + d.theme + ".webp"} alt="" />
      )}
      {done ? (
        <div className="stack success" role="status">
          <Check size={38} />
          <h2>{d.confirmation}</h2>
          {!send && (
            <>
              <p>This is a preview. Your answer wasn’t sent.</p>
              <button className="secondary" onClick={() => setDone(false)}>
                <RotateCcw />
                Try again
              </button>
            </>
          )}
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const answers: Answers = {};
            for (const f of d.fields) {
              const values = data.getAll(f.id).map(String);
              if (f.required && (!values.length || !values[0].trim()))
                return setError("Please answer “" + f.label + "”.");
              if (values.length)
                answers[f.id] = f.type === "multi" ? values : values[0];
            }
            setBusy(true);
            setError("");
            try {
              await send?.(answers);
              setDone(true);
            } catch (e) {
              setError(message(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          <div>
            <h2>{d.title}</h2>
            {d.description && <p>{d.description}</p>}
          </div>
          {d.fields.map((f) => (
            <Question key={f.id} f={f} demo={demo} />
          ))}
          <ErrorNote error={error} />
          <button disabled={busy}>
            {busy ? "Submitting…" : "Submit"}
            <ArrowRight size={17} />
          </button>
        </form>
      )}
    </section>
  );
}
export function PublicForm({ id }: { id: string }) {
  const [form, setForm] = useState<{ design: Design; revision: number }>(),
    [error, setError] = useState("");
  const [submissionId] = useState(() =>
    crypto.randomUUID().replaceAll("-", ""),
  );
  useEffect(() => {
    api("public_form", { id })
      .then(setForm)
      .catch(() => setError("This form is unavailable or closed."));
  }, [id]);
  return (
    <main className="public stack">
      {form ? (
        <Survey
          design={form.design}
          send={(answers) =>
            api("submit", {
              id,
              revision: form.revision,
              submissionId,
              answers,
            })
          }
        />
      ) : (
        <h1>{error || "Loading form…"}</h1>
      )}
      <div className="row">
        <Brand />
        <a href={repo}>Source code</a>
      </div>
    </main>
  );
}
