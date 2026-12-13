import test from "node:test";
import assert from "node:assert/strict";
import { csv, templates, field } from "../shared/forms.ts";
import { design, issue, validate } from "../server/contract.ts";

test("all built-in templates except blank are publishable", () => {
  for (const [name, make] of Object.entries(templates)) {
    const data = design.parse(make());
    assert.equal(!!issue(data), name === "blank");
  }
});
test("reject ambiguous identifiers and blank or duplicate options", () => {
  const data = templates.event();
  const f = data.fields[2];
  f.options = ["Here", " Here "];
  assert.ok(issue(design.parse(data)));
  f.options = ["Here", ""];
  assert.ok(issue(design.parse(data)));
  f.id = data.fields[0].id;
  assert.equal(design.safeParse(data).success, false);
});
test("validate types, choices, required and unknown answers", () => {
  const data = templates.blank();
  for (const [type, good, bad] of [
    ["date", "2024-02-29", "2023-02-29"],
    ["email", "a@example.org", "invalid"],
    ["rating", "4", "6"],
    ["number", "-2.7", "Infinity"],
    ["single", "A", "X"],
    ["select", "B", "C"],
    ["multi", ["A", "B"], ["A", "A"]],
    ["text", "hey", "  "],
    ["long", "note", ["note"]],
  ] as const) {
    const f = field(type, "Question", ["A", "B"], true);
    data.fields = [f];
    assert.ok(validate(data, {}));
    assert.ok(validate(data, { other: "unknown" }));
    assert.ok(
      validate(data, { [f.id]: typeof bad === "string" ? bad : [...bad] }),
    );
    assert.equal(
      validate(data, { [f.id]: typeof good === "string" ? good : [...good] }),
      undefined,
    );
  }
});
test("CSV quotes special characters and neutralizes spreadsheet formulas", () => {
  const result = csv([
    {
      id: 1,
      created: 0,
      revision: 1,
      labels: { qa: "=SUM()", qb: 'quote"' },
      answers: { qa: " \t+1", qb: "line,\nbreak" },
    },
  ]);
  assert.match(result, /"'=SUM\(\)","quote"""/);
  assert.ok(result.includes('"\' \t+1","line,\nbreak"'));
});
