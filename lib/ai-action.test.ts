import { test } from "node:test";
import assert from "node:assert/strict";
import { parseAIAction } from "./ai-action";
import { previewAction } from "./actions";
import { empty, calculate } from "./model";
const spec = {
  total: 100,
  basis: "kg/h",
  composition: { glycerol: 0.8, water: 0.1, methanol: 0.1 },
};
test("flattened AI feed fields survive validation, preview, and calculation", () => {
  const action = parseAIAction({
    type: "add",
    kind: "Feed",
    name: "Feed 1",
    ...spec,
  });
  assert.deepEqual(action, { type: "add", kind: "Feed", name: "Feed 1", spec });
  const preview = previewAction(empty, action).project;
  assert.deepEqual(preview.blocks[0].spec, spec);
  const balance = calculate(preview)[preview.blocks[0].id];
  assert.equal(balance.status, "calculated");
  for (const [component, expected] of Object.entries({
    glycerol: 80,
    water: 10,
    methanol: 10,
  }))
    assert.ok(Math.abs(balance.flows![component] - expected) < 1e-8);
});
test("nested and mixed AI specifications preserve supplied values", () => {
  const nested = parseAIAction({
    type: "add",
    kind: "Feed",
    name: "Feed",
    spec,
  });
  const mixed = parseAIAction({
    type: "add",
    kind: "Feed",
    name: "Feed",
    spec: { basis: "kg/h", total: 100 },
    composition: spec.composition,
  });
  assert.deepEqual(mixed, nested);
});
test("AI fields are never silently discarded or conflicting values overwritten", () => {
  assert.throws(
    () =>
      parseAIAction({
        type: "add",
        kind: "Feed",
        name: "Feed",
        total: 100,
        spec: { total: 200 },
      }),
    /conflicting total/,
  );
  assert.throws(
    () =>
      parseAIAction({ type: "add", kind: "Feed", name: "Feed", massRate: 100 }),
    /unrecognized/,
  );
  assert.throws(() =>
    parseAIAction({ type: "add", kind: "Feed", name: "Feed", total: "100" }),
  );
});
