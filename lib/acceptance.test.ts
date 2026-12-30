// Product v1 "done when" checks that are not already covered by name elsewhere.
// See also model.test.ts, reference.test.ts, actions.test.ts and local-projects.test.ts.
import test from "node:test";
import assert from "node:assert/strict";
import { Block, calculate, Project, projectSchema } from "./model";
import { example } from "./example";
import { previewAction } from "./actions";
import { displayStatus } from "./result-view";

const block = (id: string, kind: Block["kind"], spec: Block["spec"]): Block => ({
  id,
  kind,
  name: id,
  position: { x: 0, y: 0 },
  spec,
});
const reaction = (spec: Partial<Block["spec"]>): Project => ({
  schemaVersion: 2,
  name: "t",
  blocks: [
    block("f", "Feed", { basis: "mol/h", flows: { A: 100, B: 100 } }),
    block("r", "Reaction", {
      basis: "mol/h",
      stoichiometry: { A: -1, B: -2, C: 1 },
      reactant: "A",
      ...spec,
    }),
  ],
  streams: [
    { id: "s", name: "s", source: "f", target: "r" },
    { id: "o", name: "o", source: "r" },
  ],
});

test("a diagram with no flow specifications is valid and saves", () => {
  const diagram = projectSchema.parse({
    schemaVersion: 2,
    name: "Sketch",
    blocks: [
      block("f", "Feed", { basis: "kg/h" }),
      block("m", "Heating/Cooling", { basis: "kg/h" }),
      block("p", "Product", { basis: "kg/h" }),
    ],
    streams: [
      { id: "a", name: "a", source: "f", target: "m" },
      { id: "b", name: "b", source: "m", target: "p" },
    ],
  });
  const reopened = projectSchema.parse(JSON.parse(JSON.stringify(diagram)));
  assert.deepEqual(reopened.blocks.map((b) => b.id), ["f", "m", "p"]);
  const results = calculate(reopened);
  assert.equal(results.f.status, "incomplete");
  assert.equal(displayStatus(results.p), "awaiting recalculation");
});

test("invalid conversions explain the allowed range", () => {
  for (const conversion of [1.5, -0.1]) {
    const r = calculate(reaction({ conversion })).r;
    assert.equal(r.status, "invalid");
    assert.match(r.message, /Conversion must lie between 0 and 1/);
  }
});

test("an infeasible reaction explains why", () => {
  const r = calculate(reaction({ conversion: 0.9 })).r;
  assert.equal(r.status, "invalid");
  assert.match(r.message, /Insufficient reactant/);
  assert.match(r.message, /negative outlet component flow/);
});

test("an incomplete separator names exactly what is unresolved", () => {
  const p: Project = {
    schemaVersion: 2,
    name: "t",
    blocks: [
      block("f", "Feed", { basis: "kg/h", flows: { A: 60, B: 40 } }),
      block("x", "Separation", { basis: "kg/h", recoveries: { A: { top: 0.9 } } }),
    ],
    streams: [
      { id: "s", name: "s", source: "f", target: "x" },
      { id: "top", name: "Top", source: "x" },
      { id: "bottom", name: "Bottom", source: "x" },
    ],
  };
  const r = calculate(p).x;
  assert.equal(r.status, "incomplete");
  assert.equal(r.dof, 1);
  assert.deepEqual(r.unresolved, ["B → Top", "B → Bottom"]);
  assert.match(r.message, /Missing constraints for: B → Top, B → Bottom/);
});

test("an edit action changes only the intended block", () => {
  const feed = example.blocks.find((b) => b.kind === "Feed")!;
  const preview = previewAction(example, {
    type: "edit",
    id: feed.id,
    spec: { ...feed.spec, total: 200 },
  });
  const changed = preview.project.blocks.filter(
    (b, i) => JSON.stringify(b) !== JSON.stringify(example.blocks[i]),
  );
  assert.deepEqual(changed.map((b) => b.id), [feed.id]);
  assert.equal(example.blocks.find((b) => b.id === feed.id)!.spec.total, 100, "source not mutated");
  const product = example.blocks.find((b) => b.kind === "Product")!;
  assert.ok(Math.abs(calculate(preview.project)[product.id].total! - 200) < 1e-8);
});

test("results are never presented as verified thermodynamic predictions", () => {
  const results = calculate(projectSchema.parse(example));
  const text = Object.values(results)
    .flatMap((r) => [r.message, ...(r.warnings ?? [])])
    .join(" ");
  assert.doesNotMatch(text, /\bverified\b|\bpredicted (temperature|phase|duty)\b/i);
  const heater = example.blocks.find((b) => b.kind === "Heating/Cooling")!;
  assert.match(results[heater.id].message, /declared inputs only/);
  const stream = example.streams[0];
  assert.match(results[stream.id].message, /recorded declarations/);
});
