import { z } from "zod";
import {
  choices,
  fieldTypes,
  type Design,
  type Answers,
} from "../shared/forms.ts";

const id = z.string().regex(/^[a-f0-9]{32}$/);
const workspace = { workspace: id };
const form = { id };
const version = { ...form, revision: z.int().positive() };
const name = z.string().trim().min(1).max(80);
const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(
    /^[a-z0-9_-]{3,40}$/,
    "Use 3–40 letters, numbers, underscores or hyphens.",
  );
const credentials = { username, password: z.string().min(12).max(256) };
const question = z.strictObject({
  id: z.string().regex(/^q[a-zA-Z0-9_-]{1,63}$/),
  label: z.string().trim().max(300),
  type: z.enum(
    Object.keys(fieldTypes) as [
      keyof typeof fieldTypes,
      ...(keyof typeof fieldTypes)[],
    ],
  ),
  required: z.boolean(),
  options: z.array(z.string().trim().max(200)).max(50),
});
export const design = z
  .strictObject({
    title: z.string().trim().min(1).max(150),
    description: z.string().max(2000),
    theme: z.enum(["meadow", "dusk", "coast", "plain"]),
    confirmation: z.string().trim().min(1).max(500),
    fields: z.array(question).min(1).max(100),
  })
  .refine(
    (d) => new Set(d.fields.map((f) => f.id)).size === d.fields.length,
    "Question IDs must be unique.",
  );
export function issue(d: Design) {
  for (const f of d.fields) {
    if (!f.label) return "Give each question a label.";
    if (
      choices(f.type) &&
      (f.options.length < 2 ||
        f.options.includes("") ||
        new Set(f.options).size !== f.options.length)
    )
      return "Each choice question needs at least two unique, nonempty options.";
  }
}
export function validate(d: Design, answers: Answers) {
  if (Object.keys(answers).some((k) => !d.fields.some((f) => f.id === k)))
    return "Unexpected question.";
  for (const f of d.fields) {
    const v = answers[f.id];
    if (v === undefined || v === "" || (Array.isArray(v) && !v.length)) {
      if (f.required) return "Answer all required questions.";
      continue;
    }
    if (f.type === "multi") {
      if (
        !Array.isArray(v) ||
        v.some((s) => !f.options.includes(s)) ||
        new Set(v).size !== v.length
      )
        return "Invalid selection.";
      continue;
    }
    if (
      typeof v !== "string" ||
      !v.trim() ||
      (f.type !== "long" && v.length > 500)
    )
      return "Invalid answer.";
    if (choices(f.type) && !f.options.includes(v)) return "Invalid choice.";
    if (f.type === "email" && !z.email().safeParse(v).success)
      return "Enter a valid email address.";
    if (f.type === "rating" && !/^[1-5]$/.test(v)) return "Choose a rating.";
    if (f.type === "date" && !z.iso.date().safeParse(v).success)
      return "Enter a valid date.";
    if (
      f.type === "number" &&
      (!/^-?(?:\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(v) ||
        !Number.isFinite(Number(v)))
    )
      return "Enter a valid number.";
  }
}
function operation<T extends z.ZodRawShape>(
  description: string,
  shape: T,
  access: "public" | "user" | "session" = "user",
) {
  return { description, input: z.strictObject(shape), access };
}
export const operations = {
  register: operation(
    "Create an account and personal workspace.",
    credentials,
    "public",
  ),
  login: operation("Start a browser session.", credentials, "public"),
  logout: operation("Revoke the current credential.", {}),
  profile: operation("List your workspaces and roles.", {}),
  create_workspace: operation("Create a workspace you own.", { name }),
  members: operation("List members and roles.", workspace),
  set_member: operation(
    "Grant or suspend access for an existing username as owner.",
    { ...workspace, username, role: z.enum(["editor", "viewer", "suspended"]) },
  ),
  tokens: operation("List your unexpired API credentials.", {}),
  create_token: operation(
    "Generate a personal access token valid for 90 days.",
    { name },
    "session",
  ),
  revoke_token: operation("Revoke one of your personal access tokens.", { id }),
  templates: operation("List built-in form designs with fresh field IDs.", {}),
  list_forms: operation(
    "List forms, including archived forms, newest first. Use before for pagination.",
    { ...workspace, before: z.int().optional() },
  ),
  create_form: operation("Create a draft from a design or start blank.", {
    ...workspace,
    design: design.optional(),
  }),
  get_form: operation("Read the latest design and revision.", form),
  save_form: operation(
    "Save the entire draft using its current revision. Preserve stable question IDs.",
    { ...version, design },
  ),
  publish: operation(
    "Publish the saved revision at its stable public URL.",
    version,
  ),
  close_form: operation("Stop collecting responses.", version),
  archive_form: operation(
    "Archive a form and disable its public link.",
    version,
  ),
  restore_form: operation("Restore an archived form to drafts.", version),
  responses: operation(
    "Read up to 100 submissions with original question labels. Pass the last ID as before.",
    { ...form, before: z.int().positive().optional() },
  ),
  public_form: operation("Read the current public form.", form, "public"),
  submit: operation(
    "Submit answers by question ID against the live revision. Use strings, or string arrays for checkboxes.",
    {
      ...version,
      answers: z.record(
        question.shape.id,
        z.union([z.string().max(10000), z.array(z.string().max(200)).max(50)]),
      ),
      submissionId: id.describe("Unique random hex ID for safe retries"),
    },
    "public",
  ),
};
export type Op = keyof typeof operations;
export type Input<K extends Op> = z.infer<(typeof operations)[K]["input"]>;
const ok = z.strictObject({ ok: z.literal(true) });
const role = z.enum(["owner", "editor", "viewer"]);
const summary = z.strictObject({
  id,
  title: design.shape.title,
  theme: design.shape.theme,
  status: z.enum(["draft", "published", "closed", "archived"]),
  updated: z.int(),
  count: z.int(),
  revision: version.revision,
  liveRevision: version.revision.nullable(),
});
const record = summary.extend({ ...workspace, design });
export const outputs = {
  register: ok,
  login: ok,
  logout: ok,
  profile: z.strictObject({
    username,
    workspaces: z.array(z.strictObject({ id, name, role })),
  }),
  create_workspace: z.strictObject({ id }),
  members: z.strictObject({
    members: z.array(
      z.strictObject({ username, role: role.or(z.literal("suspended")) }),
    ),
  }),
  set_member: ok,
  tokens: z.strictObject({
    tokens: z.array(z.strictObject({ id, name, expires: z.int() })),
  }),
  create_token: z.strictObject({ token: z.string(), expires: z.int() }),
  revoke_token: ok,
  templates: z.strictObject({ templates: z.record(z.string(), design) }),
  list_forms: z.strictObject({ forms: z.array(summary) }),
  create_form: record,
  get_form: record,
  save_form: record,
  publish: record,
  close_form: record,
  archive_form: record,
  restore_form: record,
  responses: z.strictObject({
    responses: z.array(
      z.strictObject({
        id: z.int(),
        created: z.int(),
        revision: version.revision,
        labels: z.record(question.shape.id, question.shape.label),
        answers: operations.submit.input.shape.answers,
      }),
    ),
  }),
  public_form: z.strictObject({ design, revision: version.revision }),
  submit: ok,
} satisfies Record<Op, z.ZodType>;
export const openapi = {
  openapi: "3.1.0",
  info: { title: "Forms API", version: "1.0.0" },
  components: {
    securitySchemes: {
      token: { type: "http", scheme: "bearer" },
      session: { type: "apiKey", in: "cookie", name: "forms_session" },
    },
  },
  paths: Object.fromEntries(
    Object.entries(operations).map(([key, o]) => [
      "/api/v1/" + key,
      {
        post: {
          operationId: key,
          description: o.description,
          security:
            o.access === "public"
              ? []
              : o.access === "session"
                ? [{ session: [] }]
                : [{ token: [] }, { session: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": { schema: z.toJSONSchema(o.input) },
            },
          },
          responses: {
            "200": {
              description: "Success",
              content: {
                "application/json": {
                  schema: z.toJSONSchema(outputs[key as Op]),
                },
              },
            },
            default: {
              description: "Request failed",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: { error: { type: "string" } },
                  },
                },
              },
            },
          },
        },
      },
    ]),
  ),
};
