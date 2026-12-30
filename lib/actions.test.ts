import { test } from "node:test";
import assert from "node:assert/strict";
import { previewAction } from "./actions";
import { example } from "./example";
test("action preview is validated and does not mutate source", () => {
  const before = JSON.stringify(example);
  const preview = previewAction(example, {
    type: "add",
    kind: "Mixer",
    name: "Blend",
  });
  assert.equal(preview.project.blocks.length, example.blocks.length + 1);
  assert.equal(JSON.stringify(example), before);
  assert.throws(() =>
    previewAction(example, { type: "add", kind: "Invented", name: "x" }),
  );
});
test("replacement checks connections and retains specification data", () => {
  assert.throws(() =>
    previewAction(example, { type: "replace", id: "mix", kind: "Feed" }),
  );
  const p = previewAction(example, {
    type: "replace",
    id: "heat",
    kind: "Separation",
  });
  assert.deepEqual(
    p.project.blocks.find((b) => b.id === "heat")?.spec,
    example.blocks.find((b) => b.id === "heat")?.spec,
  );
  assert.ok(p.notes.length);
});
test("add preview retains only explicitly provided specifications and validates connection IDs", () => {
  const p = previewAction(example, {
    type: "add",
    kind: "Feed",
    name: "Explicit feed",
    spec: { basis: "mol/h", flows: { A: 2 } },
    connectTo: "mix",
  });
  const added = p.project.blocks.at(-1)!;
  assert.deepEqual(added.spec, { basis: "mol/h", flows: { A: 2 } });
  assert.ok(
    p.project.streams.some((s) => s.source === added.id && s.target === "mix"),
  );
  assert.throws(() =>
    previewAction(example, {
      type: "add",
      kind: "Feed",
      name: "Bad link",
      connectTo: "missing",
    }),
  );
});
test("replacement identifies thermal specifications unused by a splitter", () => {
  const p = previewAction(example, {
    type: "replace",
    id: "heat",
    kind: "Splitter",
  });
  assert.match(p.notes.join(" "), /temperature/);
  assert.match(p.notes.join(" "), /pressureDrop/);
});
