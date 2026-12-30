import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, Project } from "./model";
import { nextBlockPosition } from "./placement";
import { previewAction } from "./actions";
const project: Project = {
  ...empty,
  blocks: [
    {
      id: "a",
      name: "Feed",
      kind: "Feed",
      position: { x: 100, y: 80 },
      spec: { basis: "kg/h" },
    },
    {
      id: "b",
      name: "Separator",
      kind: "Separation",
      position: { x: 400, y: 240 },
      spec: { basis: "kg/h", outletCount: 12 },
    },
  ],
};
test("automatic placement clears the full width of large separator blocks", () => {
  assert.deepEqual(nextBlockPosition(project), { x: 816, y: 240 });
  assert.deepEqual(nextBlockPosition(project, "a"), { x: 816, y: 80 });
  assert.deepEqual(nextBlockPosition(empty), { x: 100, y: 100 });
});
test("successive AI additions are placed to the right without overlaps", () => {
  const first = previewAction(project, {
    type: "add",
    kind: "Mixer",
    name: "Blend",
  }).project;
  const second = previewAction(first, {
    type: "add",
    kind: "Product",
    name: "Product",
  }).project;
  assert.equal(
    second.blocks.at(-1)!.position.x,
    first.blocks.at(-1)!.position.x + 250,
  );
});
