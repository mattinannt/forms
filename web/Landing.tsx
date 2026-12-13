import {
  ArrowRight,
  Blocks,
  CodeXml,
  Database,
  UsersRound,
  Sprout,
  Plus,
} from "lucide-react";
import { templates } from "../shared/forms";
import { Header, Footer, repo, Git } from "./ui";
import { Survey } from "./Response";

export function Templates({ choose }: { choose?: (key: string) => void }) {
  return (
    <div className="cards">
      {Object.keys(templates)
        .filter((k) => k !== "blank")
        .map((key) => {
          const d = templates[key]();
          const body = (
            <>
              <div className={"swatch " + d.theme}>
                {d.theme === "plain" ? (
                  <UsersRound size={36} />
                ) : (
                  <img src={"/" + d.theme + ".webp"} alt="" loading="lazy" />
                )}
              </div>
              <span className="between">
                {d.title}
                <Plus size={19} />
              </span>
            </>
          );
          return choose ? (
            <button key={key} className="tile" onClick={() => choose(key)}>
              {body}
            </button>
          ) : (
            <a key={key} className="tile" href={"/signup?template=" + key}>
              {body}
            </a>
          );
        })}
    </div>
  );
}
export function Landing() {
  const d = templates.feedback();
  d.description = "";
  d.fields = d.fields.slice(0, 2);
  d.fields[0].label = "How was your experience?";
  return (
    <>
      <main>
        <div className="sky">
          <Header />
          <div className="hero wrap">
            <section className="intro">
              <a href={repo} className="pill">
                <Sprout size={17} /> Free &amp; open source
              </a>
              <h1>
                Beautiful forms.
                <br />
                <em>Open by nature.</em>
              </h1>
              <p>
                Build forms and surveys in minutes. Keep control of your data
                and get every feature for free.
              </p>
              <div className="row actions">
                <a className="btn" href="/signup">
                  Create a form <ArrowRight size={19} />
                </a>
                <a className="btn secondary" href={repo}>
                  <Git />
                  View on GitHub
                </a>
              </div>
            </section>
            <div className="example">
              <div className="note" aria-hidden="true">
                Try it out!
                <svg
                  width="61"
                  height="59"
                  viewBox="0 0 61 59"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="1.9"
                >
                  <path d="M5 4C2 45 47 39 33 21C22 8 8 55 56 48m-10-7 11 7-10 8" />
                </svg>
              </div>
              <Survey design={d} demo />
            </div>
          </div>
          <img className="landscape" src="/hills.webp" alt="" />
        </div>
        <section className="wrap section" id="templates">
          <div className="between">
            <h2>Start with a template</h2>
            <a href="/signup">
              Start from scratch <ArrowRight size={17} />
            </a>
          </div>
          <Templates />
        </section>
        <section className="wrap section" id="features">
          <h2>Everything included, for everyone.</h2>
          <div className="cards">
            {(
              [
                [
                  Blocks,
                  "Make it yours",
                  "Combine nine question types, customize covers and preview before publishing.",
                ],
                [
                  UsersRound,
                  "Work together",
                  "Organize forms in workspaces with owner, editor and viewer roles.",
                ],
                [
                  Database,
                  "Keep your data",
                  "Export responses as CSV or run the entire application on your own server.",
                ],
                [
                  CodeXml,
                  "Automate with agents",
                  "Connect your tools through the JSON API or the built-in MCP server.",
                ],
              ] as const
            ).map(([Icon, title, text]) => (
              <article key={String(title)}>
                <Icon />
                <h3>{String(title)}</h3>
                <p>{String(text)}</p>
              </article>
            ))}
          </div>
          <a className="btn" href="/docs">
            Read the docs <ArrowRight size={18} />
          </a>
        </section>
      </main>
      <Footer />
    </>
  );
}
