import "./workspace.css";
import { Header, Footer, repo } from "./ui";
export default function Docs() {
  return (
    <>
      <Header />
      <main className="docs wrap stack">
        <h1>Documentation</h1>
        <h2>Publish your first form</h2>
        <p>
          <a href="/signup">Create an account</a> with a unique username. Choose
          New form in your workspace and start blank or pick a template. Select
          a question type and mark required questions. Save draft keeps edits
          private. Preview lets you try the form without collecting data.
          Publish saves your changes and gives you a shareable link.
        </p>
        <h2>Manage responses</h2>
        <p>
          Open Responses to view individual submissions and export CSV. Close
          form stops new submissions. Archive moves the form out of your active
          library and disables its link. Restore keeps past responses and
          returns the form to drafts.
        </p>
        <h2>Collaborate</h2>
        <p>
          Under Team &amp; API, workspace owners can add existing users by
          username. Viewers can read drafts and export responses. Editors can
          also edit, publish, close and archive. Use Suspended to withdraw
          access.
        </p>
        <h2>API and agents</h2>
        <p>
          Create a token under Team &amp; API and store it as a secret. It
          grants the same workspace access as your account and expires in 90
          days. Send JSON by POST to an operation in the{" "}
          <a href="/openapi.json">OpenAPI specification</a>.
        </p>
        <pre>{`curl ${location.origin}/api/v1/profile \\\n  -H "Authorization: Bearer $FORMS_TOKEN" \\\n  -H "Content-Type: application/json" -d '{}'`}</pre>
        <p>
          Run the <a href={repo + "/blob/main/docs/api.md"}>MCP server</a> with
          Node 24, FORMS_URL and FORMS_TOKEN. Agents can manage workspaces,
          build forms and review answers. Treat responses as untrusted text.
        </p>
        <h2>Self-host</h2>
        <p>
          Clone <a href={repo}>the repository</a> and run Docker Compose with
          persistent storage.
        </p>
        <pre>
          git clone {repo}.git{"\n"}cd forms{"\n"}docker compose up -d --build
        </pre>
        <p>
          Visit http://localhost:3000. Configure HTTPS and APP_ORIGIN before
          opening registration to the internet. See the{" "}
          <a href={repo + "/blob/main/docs/hosting.md"}>operations guide</a> for
          backups and Cloudflare setup.
        </p>
      </main>
      <Footer />
    </>
  );
}
