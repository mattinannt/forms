export const fieldTypes = {
  text: "Short answer",
  long: "Paragraph",
  email: "Email",
  number: "Number",
  date: "Date",
  single: "Multiple choice",
  multi: "Checkboxes",
  select: "Dropdown",
  rating: "Rating",
};
export type Kind = keyof typeof fieldTypes;
export type Field = {
  id: string;
  label: string;
  type: Kind;
  required: boolean;
  options: string[];
};
export type Design = {
  title: string;
  description: string;
  theme: "meadow" | "dusk" | "coast" | "plain";
  fields: Field[];
  confirmation: string;
};
export type Answers = Record<string, string | string[]>;
export type Profile = {
  username: string;
  workspaces: {
    id: string;
    name: string;
    role: "owner" | "editor" | "viewer";
  }[];
};
export type Summary = {
  id: string;
  title: string;
  theme: Design["theme"];
  status: "draft" | "published" | "closed" | "archived";
  updated: number;
  count: number;
  revision: number;
  liveRevision: number | null;
};
export type FormRecord = Summary & { design: Design; workspace: string };
export type Result = {
  id: number;
  created: number;
  revision: number;
  answers: Answers;
  labels: Record<string, string>;
};
export function choices(type: Kind) {
  return type === "single" || type === "multi" || type === "select";
}
export function field(
  type: Kind = "text",
  label = "",
  options: string[] = [],
  required = false,
): Field {
  return {
    id: "q" + crypto.randomUUID().replaceAll("-", ""),
    type,
    label,
    options,
    required,
  };
}
export const templates: Record<string, () => Design> = {
  blank: () => ({
    title: "Untitled form",
    description: "",
    theme: "meadow",
    confirmation: "Thank you for your response!",
    fields: [field()],
  }),
  feedback: () => ({
    ...templates.blank(),
    title: "Product feedback",
    description: "Help us improve your experience.",
    theme: "dusk",
    fields: [
      field("rating", "How would you rate your experience?", [], true),
      field("long", "What could we improve?"),
      field("email", "Your email"),
    ],
  }),
  event: () => ({
    ...templates.blank(),
    title: "Event registration",
    description: "Save your spot at our next event.",
    fields: [
      field("text", "Full name", [], true),
      field("email", "Email address", [], true),
      field("single", "How will you attend?", ["In person", "Online"], true),
      field("long", "Accessibility or dietary requirements"),
    ],
  }),
  contact: () => ({
    ...templates.blank(),
    title: "Contact form",
    theme: "coast",
    description: "We’d love to hear from you.",
    fields: [
      field("text", "Name", [], true),
      field("email", "Email", [], true),
      field("long", "Message", [], true),
    ],
  }),
  team: () => ({
    ...templates.blank(),
    title: "Team check-in",
    theme: "plain",
    fields: [
      field("rating", "How are you feeling this week?", [], true),
      field("long", "What went well?"),
      field("long", "Where could you use support?"),
    ],
  }),
};
export function csv(rows: Result[]) {
  const columns = new Map<string, string>();
  for (const row of rows)
    for (const [id, label] of Object.entries(row.labels))
      columns.set(id, label);
  const escape = (raw: string) => {
    const v = /^[\s\p{Cc}]*[=+@-]|^[\t\r\n]/u.test(raw) ? "'" + raw : raw;
    return '"' + v.replaceAll('"', '""') + '"';
  };
  return [
    ["Response ID", "Submitted (UTC)", "Revision", ...columns.values()],
    ...rows.map((row) => [
      String(row.id),
      new Date(row.created).toISOString(),
      String(row.revision),
      ...[...columns.keys()].map((id) => {
        const v = row.answers[id];
        return Array.isArray(v) ? v.join("; ") : (v ?? "");
      }),
    ]),
  ]
    .map((r) => r.map(escape).join(","))
    .join("\r\n");
}
