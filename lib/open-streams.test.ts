import { test } from "node:test";
import assert from "node:assert/strict";
import { empty, Block, projectSchema, calculate } from "./model";
import { connectAddition } from "./connections";
import {
  attachStream,
  removeBlock,
  openStreamNodes,
  openEndpointId,
} from "./open-streams";
const block = (
  id: string,
  kind: Block["kind"],
  spec: Block["spec"] = { basis: "kg/h" },
): Block => ({ id, name: id, kind, spec, position: { x: 0, y: 0 } });
test("standalone feed has a calculated outlet and stable export identity", () => {
  const p = projectSchema.parse({
    ...empty,
    blocks: [block("f", "Feed", { basis: "kg/h", flows: { water: 100 } })],
  });
  assert.equal(p.streams.length, 1);
  assert.equal(p.streams[0].target, undefined);
  const results = calculate(p);
  assert.equal(results.f.status, "calculated");
  assert.deepEqual(results[p.streams[0].id].flows, { water: 100 });
  assert.deepEqual(projectSchema.parse(JSON.parse(JSON.stringify(p))), p);
  assert.equal(openStreamNodes(p).length, 1);
});
test("separator calculates configured outlets without downstream equipment", () => {
  let p = projectSchema.parse({
    ...empty,
    blocks: [
      block("f", "Feed", { basis: "kg/h", flows: { water: 100 } }),
      block("sep", "Separation", { basis: "kg/h", outletCount: 3 }),
    ],
    streams: [{ id: "in", name: "In", source: "f", target: "sep" }],
  });
  const outs = p.streams.filter((s) => s.source === "sep");
  p.blocks[1].spec.recoveries = {
    water: { [outs[0].id]: 0.2, [outs[1].id]: 0.3 },
  };
  p = projectSchema.parse(p);
  const result = calculate(p);
  assert.equal(result.sep.status, "calculated");
  assert.deepEqual(
    outs.map((s) => result[s.id].total),
    [20, 30, 50],
  );
  assert.equal(openStreamNodes(p).length, 3);
});
test("connecting and removing downstream equipment preserves stream data", () => {
  const p = projectSchema.parse({ ...empty, blocks: [block("f", "Feed")] });
  const stream = p.streams[0];
  stream.name = "Named outlet";
  stream.conditions = { temperature: 30 };
  const next = connectAddition(p, block("h", "Heating/Cooling")).project;
  assert.deepEqual(next.streams[0], { ...stream, target: "h" });
  const detached = projectSchema.parse(removeBlock(next, "h"));
  assert.deepEqual(detached.streams[0], { ...stream, target: undefined });
  const withProduct = {
    ...detached,
    blocks: [...detached.blocks, block("p", "Product")],
  };
  const attached = attachStream(withProduct, openEndpointId(stream.id), "p");
  assert.equal(attached.streams.length, 1);
  assert.equal(attached.streams[0].id, stream.id);
  assert.equal(attached.streams[0].target, "p");
});
test("open outlets do not conceal missing inlets or missing split specifications", () => {
  const p = projectSchema.parse({
    ...empty,
    blocks: [block("h", "Heating/Cooling")],
  });
  assert.equal(calculate(p).h.status, "incomplete");
  assert.match(calculate(p).h.message, /inlet/);
  const f = projectSchema.parse({ ...empty, blocks: [block("f", "Feed")] });
  assert.equal(calculate(f).f.status, "incomplete");
});
test("AI explicit downstream connection reuses its populated outlet", async () => {
  const { previewAction } = await import("./actions");
  const p = { ...empty, blocks: [block("p", "Product")] };
  const next = previewAction(p, {
    type: "add",
    kind: "Feed",
    name: "Feed",
    connectTo: "p",
  }).project;
  assert.equal(next.streams.length, 1);
  assert.equal(next.streams[0].target, "p");
});

test("mixer accepts two, three, and more feed streams with one combined open outlet", () => {
  let p = projectSchema.parse({
    ...empty,
    blocks: [
      ...[1, 2, 3, 4].map((i) =>
        block(`f${i}`, "Feed", { basis: "kg/h", flows: { water: i * 10 } }),
      ),
      block("mix", "Mixer"),
    ],
  });
  for (let i = 1; i <= 4; i++) {
    p = projectSchema.parse(attachStream(p, `f${i}`, "mix"));
    const results = calculate(p);
    if (i === 1) assert.equal(results.mix.status, "incomplete");
    else {
      assert.equal(results.mix.status, "calculated");
      assert.equal(results.mix.total, ((i * (i + 1)) / 2) * 10);
      const outlet = p.streams.find((s) => s.source === "mix")!;
      assert.equal(outlet.target, undefined);
      assert.equal(results[outlet.id].total, results.mix.total);
    }
  }
  assert.equal(p.streams.filter((s) => s.target === "mix").length, 4);
  assert.equal(p.streams.filter((s) => s.source === "mix").length, 1);
});
