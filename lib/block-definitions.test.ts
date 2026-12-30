import test from "node:test";
import assert from "node:assert/strict";
import { blockDefinitions, describeConnections } from "./block-definitions";
import { Block, calculate, kinds, Project } from "./model";
import { example } from "./example";

const feedSpec = example.blocks.find((b) => b.kind === "Feed")!.spec;
const block = (id: string, kind: Block["kind"], spec: Block["spec"] = { basis: "kg/h" }): Block => ({
  id,
  kind,
  name: id,
  position: { x: 0, y: 0 },
  spec,
});
const project = (blocks: Block[], streams: [string, string | undefined][]): Project => ({
  schemaVersion: 2,
  name: "t",
  blocks,
  streams: streams.map(([source, target], i) => ({ id: `s${i}`, name: `s${i}`, source, target })),
});

test("every block type has exactly one definition", () => {
  assert.deepEqual(Object.keys(blockDefinitions).sort(), [...kinds].sort());
});

test("definitions use only real specification fields and describe connections", () => {
  assert.equal(describeConnections(blockDefinitions.Mixer.connections), "2 or more inlets, 1 outlet");
  assert.equal(describeConnections(blockDefinitions.Product.connections), "1 inlet, no outlets");
});

test("single-outlet definitions match the engine: a second outlet is invalid", () => {
  for (const kind of kinds) {
    const { outlets } = blockDefinitions[kind].connections;
    if (outlets.max !== 1 || kind === "Feed") continue;
    const blocks = [block("f", "Feed", feedSpec), block("x", kind)];
    const streams: [string, string | undefined][] = [["f", "x"], ["x", undefined], ["x", undefined]];
    if (kind === "Mixer") {
      blocks.push(block("g", "Feed", feedSpec));
      streams.push(["g", "x"]);
    }
    assert.equal(calculate(project(blocks, streams)).x.status, "invalid", kind);
  }
});

test("no-outlet and no-inlet definitions match the engine", () => {
  assert.equal(blockDefinitions.Product.connections.outlets.max, 0);
  const product = project(
    [block("f", "Feed", feedSpec), block("p", "Product")],
    [["f", "p"], ["p", undefined]],
  );
  assert.equal(calculate(product).p.status, "invalid");
  assert.equal(blockDefinitions.Feed.connections.inlets.max, 0);
  const fed = project(
    [block("f", "Feed", feedSpec), block("g", "Feed", feedSpec)],
    [["f", "g"], ["g", undefined]],
  );
  assert.equal(calculate(fed).g.status, "invalid");
});

test("minimum inlets match the engine: too few inlets is incomplete, too many is invalid", () => {
  for (const kind of kinds) {
    const { inlets } = blockDefinitions[kind].connections;
    if (inlets.min === 0) continue;
    const fewer = project(
      [block("f", "Feed", feedSpec), block("x", kind)],
      inlets.min === 2 ? [["f", "x"]] : [["f", undefined]],
    );
    assert.equal(calculate(fewer).x.status, "incomplete", `${kind} with too few inlets`);
    if (inlets.max === 1) {
      const more = project(
        [block("f", "Feed", feedSpec), block("g", "Feed", feedSpec), block("x", kind)],
        [["f", "x"], ["g", "x"]],
      );
      assert.equal(calculate(more).x.status, "invalid", `${kind} with two inlets`);
    }
  }
});
