import test from "node:test";
import assert from "node:assert/strict";
import { example as raw } from "./example";
import { movedProject, withPositions } from "./drag";
import { openStreamNodes } from "./open-streams";
import { calculate, projectSchema } from "./model";
// Loading populates open outlet streams, as the app does.
const example = projectSchema.parse(raw);

test("dragged positions are displayed without changing the saved project", () => {
  const id = example.blocks[0].id;
  const shown = withPositions(example, { [id]: { x: 999, y: 555 } });
  assert.deepEqual(shown.blocks[0].position, { x: 999, y: 555 });
  assert.notDeepEqual(example.blocks[0].position, { x: 999, y: 555 });
  assert.equal(withPositions(example, {}), example);
});

test("open outlet endpoints follow a dragged block", () => {
  // Without the Product block, the heater's outlet stream is open.
  const product = example.blocks.find((b) => b.kind === "Product")!;
  const open = projectSchema.parse({
    ...example,
    blocks: example.blocks.filter((b) => b !== product),
    streams: example.streams.map((s) =>
      s.target === product.id ? { ...s, target: undefined } : s,
    ),
  });
  const last = open.blocks.find((b) =>
    open.streams.some((s) => s.source === b.id && !s.target),
  )!;
  const before = openStreamNodes(open).map((n) => n.position);
  const shown = withPositions(open, {
    [last.id]: { x: last.position.x + 40, y: last.position.y + 25 },
  });
  const after = openStreamNodes(shown).map((n) => n.position);
  assert.ok(before.length > 0);
  after.forEach((p, i) => {
    assert.equal(p.x - before[i].x, 40);
    assert.equal(p.y - before[i].y, 25);
  });
});

test("ending a drag commits moved positions only; a click without movement commits nothing", () => {
  const b = example.blocks[1];
  assert.equal(movedProject(example, { [b.id]: { ...b.position } }), null);
  assert.equal(movedProject(example, {}), null);
  const moved = movedProject(example, { [b.id]: { x: 1, y: 2 } })!;
  assert.deepEqual(moved.blocks[1].position, { x: 1, y: 2 });
  assert.deepEqual(moved.streams, example.streams);
  assert.deepEqual(calculate(moved), calculate(example));
});
