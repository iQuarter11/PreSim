import { test } from "node:test";
import assert from "node:assert/strict";
import { connectAddition } from "./connections";
import { Block, empty, projectSchema } from "./model";
import { previewAction } from "./actions";
const b = (id: string, kind: Block["kind"]): Block => ({
  id,
  name: id,
  kind,
  position: { x: 0, y: 0 },
  spec: { basis: "kg/h" },
});
test("successive unit additions connect previous output to the new input", () => {
  const feed = b("f", "Feed");
  const first = connectAddition(
    { ...empty, blocks: [feed] },
    b("h", "Heating/Cooling"),
  );
  const next = connectAddition(first.project, b("p", "Product"));
  assert.deepEqual(
    next.project.streams.map((s) => [s.source, s.target]),
    [
      ["f", "h"],
      ["h", "p"],
    ],
  );
  assert.deepEqual(
    next.project.streams.map((s) => s.name),
    ["S1", "S2"],
  );
  assert.deepEqual(
    projectSchema.parse(JSON.parse(JSON.stringify(next.project))),
    next.project,
  );
});
test("feeds and Product endpoints do not get invalid automatic connections", () => {
  assert.equal(
    connectAddition(
      { ...empty, blocks: [b("f", "Feed")] },
      b("f2", "Feed"),
    ).project.streams.filter((s) => s.target).length,
    0,
  );
  assert.equal(
    connectAddition(
      { ...empty, blocks: [b("p", "Product")] },
      b("h", "Heating/Cooling"),
    ).project.streams.filter((s) => s.target).length,
    0,
  );
});
test("separator asks for an available outlet and preserves the chosen port", () => {
  const p = { ...empty, blocks: [b("s", "Separation")] };
  const pending = connectAddition(p, b("h", "Heating/Cooling"));
  assert.deepEqual(pending.choices?.ports, [1, 2]);
  assert.equal(pending.project.streams.filter((s) => s.target).length, 0);
  const ready = connectAddition(p, b("h", "Heating/Cooling"), undefined, 2);
  assert.equal(
    ready.project.streams.find((s) => s.target === "h")!.sourcePort,
    2,
  );
  assert.equal(ready.project.streams[0].source, "s");
  const remaining = {
    ...ready.project,
    blocks: [...ready.project.blocks.slice(1), ready.project.blocks[0]],
  };
  const auto = connectAddition(remaining, b("r", "Reaction"));
  assert.equal(
    auto.project.streams.find((s) => s.target === "r")!.sourcePort,
    1,
  );
});
test("occupied single outputs are not silently branched", () => {
  const p = {
    ...empty,
    blocks: [b("f", "Feed"), b("p", "Product")],
    streams: [{ id: "s", name: "S1", source: "f", target: "p" }],
  };
  assert.throws(
    () => connectAddition(p, b("h", "Heating/Cooling"), "f"),
    /already/,
  );
});
test("AI additions use the same automatic connection rule and support explicit opt-out", () => {
  const p = { ...empty, blocks: [b("f", "Feed")] };
  const connected = previewAction(p, {
    type: "add",
    kind: "Heating/Cooling",
    name: "Heater",
  });
  assert.equal(connected.project.streams[0].source, "f");
  const unconnected = previewAction(p, {
    type: "add",
    kind: "Heating/Cooling",
    name: "Heater",
    autoConnect: false,
  });
  assert.equal(unconnected.project.streams.filter((s) => s.target).length, 0);
});
