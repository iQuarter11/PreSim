import test from "node:test";
import assert from "node:assert/strict";
import { example } from "./example";
import { calculate, Project } from "./model";
import { displayStatus, splitNotes, statusClass } from "./result-view";

const byKind = (p: Project, kind: string) =>
  p.blocks.find((b) => b.kind === kind)!.id;

test("blocks downstream of an unresolved block show as awaiting recalculation", () => {
  const feed = byKind(example, "Feed");
  const broken: Project = {
    ...example,
    blocks: example.blocks.map((b) =>
      b.id === feed ? { ...b, spec: { basis: "kg/h" } } : b,
    ),
  };
  const results = calculate(broken);
  assert.equal(displayStatus(results[feed]), "incomplete");
  const heater = byKind(broken, "Heating/Cooling");
  assert.equal(displayStatus(results[heater]), "awaiting recalculation");
  assert.equal(statusClass("awaiting recalculation"), "awaiting");
  // Once the upstream feed is restored, the downstream block is calculated again.
  assert.equal(displayStatus(calculate(example)[heater]), "calculated");
});

test("other statuses are shown unchanged", () => {
  for (const status of ["calculated", "incomplete", "invalid", "unsupported"] as const)
    assert.equal(displayStatus({ status, message: "x" }), status);
});

test("engine assumptions are separated from warnings", () => {
  const results = calculate(example);
  const splitter = results[byKind(example, "Splitter")];
  const heater = results[byKind(example, "Heating/Cooling")];
  const notes = [...(splitter.warnings ?? []), ...(heater.warnings ?? [])];
  const { assumptions, warnings } = splitNotes(notes);
  assert.ok(
    assumptions.some((a) => a.includes("no-change assumption")),
    "splitter no-change assumption",
  );
  assert.ok(warnings.every((w) => !/assum/i.test(w)));
  assert.equal(assumptions.length + warnings.length, notes.length);
  assert.deepEqual(splitNotes(undefined), { assumptions: [], warnings: [] });
});
