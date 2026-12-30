import { test } from "node:test";
import assert from "node:assert/strict";
import {
  calculate,
  projectSchema,
  empty,
  Project,
  Block,
  actionSchema,
} from "./model";
const block = (
  id: string,
  kind: Block["kind"],
  spec: Partial<Block["spec"]> = {},
): Block => ({
  id,
  name: id,
  kind,
  position: { x: 0, y: 0 },
  spec: { basis: "kg/h", ...spec },
});
const stream = (id: string, source: string, target: string) => ({
  id,
  name: id,
  source,
  target,
});
const feed = block("f", "Feed", {
  total: 100,
  composition: { glycerol: 0.8, water: 0.1, methanol: 0.05, FFAs: 0.05 },
});
function project(blocks: Block[], streams: Project["streams"] = []): Project {
  return { ...empty, blocks, streams };
}
const near = (actual: number | undefined, expected: number) =>
  assert.ok(
    actual !== undefined && Math.abs(actual - expected) < 1e-7,
    `${actual} differs from ${expected}`,
  );
const flowsNear = (
  actual: Record<string, number> | undefined,
  expected: Record<string, number>,
) => {
  assert.ok(actual);
  assert.deepEqual(Object.keys(actual!).sort(), Object.keys(expected).sort());
  for (const k of Object.keys(expected)) near(actual![k], expected[k]);
};
test("100 kg/h feed gives exact component flows", () =>
  flowsNear(calculate(project([feed])).f.flows, {
    glycerol: 80,
    water: 10,
    methanol: 5,
    FFAs: 5,
  }));
test("30/70 splitter and mixer conserve all components", () => {
  const p = project(
    [
      feed,
      block("s", "Splitter", { splits: { a: 0.3, b: 0.7 } }),
      block("m", "Mixer"),
    ],
    [stream("in", "f", "s"), stream("a", "s", "m"), stream("b", "s", "m")],
  );
  assert.deepEqual(calculate(p).m.flows, calculate(p).f.flows);
});
test("incomplete separation identifies missing component distributions", () => {
  const p = project(
    [
      feed,
      block("s", "Separation"),
      block("p", "Product"),
      block("q", "Product"),
    ],
    [stream("i", "f", "s"), stream("a", "s", "p"), stream("b", "s", "q")],
  );
  assert.match(calculate(p).s.message, /glycerol/);
  assert.equal(calculate(p).s.status, "incomplete");
});
test("reaction detects insufficient B", () => {
  const p = project(
    [
      block("f", "Feed", { basis: "mol/h", flows: { A: 100, B: 100 } }),
      block("r", "Reaction", {
        basis: "mol/h",
        stoichiometry: { A: -1, B: -2, C: 1 },
        reactant: "A",
        conversion: 0.9,
      }),
    ],
    [stream("s", "f", "r")],
  );
  assert.equal(calculate(p).r.status, "invalid");
});
test("heater preserves material and declares no duty calculation", () => {
  const p = project(
    [
      feed,
      block("h", "Heating/Cooling", { temperature: 80 }),
      block("p", "Product"),
    ],
    [stream("s", "f", "h"), stream("out", "h", "p")],
  );
  assert.deepEqual(calculate(p).h.flows, calculate(p).f.flows);
  assert.match(calculate(p).h.message, /declared inputs/);
});
test("upstream edit recomputes downstream", () => {
  const p = project([feed, block("m", "Product")], [stream("s", "f", "m")]);
  const before = calculate(p);
  p.blocks[0] = { ...feed, spec: { basis: "kg/h", flows: { water: 20 } } };
  assert.notDeepEqual(calculate(p).m.flows, before.m.flows);
});
test("incomplete diagram survives JSON roundtrip", () => {
  const p = project([block("s", "Separation")]);
  assert.deepEqual(
    projectSchema.parse(JSON.parse(JSON.stringify(projectSchema.parse(p)))),
    projectSchema.parse(p),
  );
});
test("schema rejects broken references, duplicate IDs and unknown specs", () => {
  assert.equal(
    projectSchema.safeParse(project([feed], [stream("x", "f", "missing")]))
      .success,
    false,
  );
  assert.equal(projectSchema.safeParse(project([feed, feed])).success, false);
  assert.equal(
    actionSchema.safeParse({ type: "edit", id: "f", spec: { madeUp: 2 } })
      .success,
    false,
  );
});
test("recycle can be saved but calculation is unsupported", () => {
  const p = project(
    [block("a", "Mixer"), block("b", "Heating/Cooling")],
    [stream("x", "a", "b"), stream("y", "b", "a")],
  );
  assert.equal(projectSchema.safeParse(p).success, true);
  assert.equal(calculate(p).a.status, "unsupported");
});
test("feed rejects contradictory specifications and negative flow", () => {
  assert.equal(
    calculate(
      project([
        block("f", "Feed", {
          total: 10,
          composition: { A: 1 },
          flows: { A: 2 },
        }),
      ]),
    ).f.status,
    "invalid",
  );
  assert.equal(
    calculate(project([block("f", "Feed", { flows: { A: -1 } })])).f.status,
    "invalid",
  );
});
test("one independent splitter fraction determines second outlet", () => {
  const p = project(
    [
      feed,
      block("s", "Splitter", { splits: { a: 0.3 } }),
      block("p", "Product"),
      block("q", "Product"),
    ],
    [stream("i", "f", "s"), stream("a", "s", "p"), stream("b", "s", "q")],
  );
  near(calculate(p).b.total, 70);
});
test("downstream of invalid feed is unresolved rather than a false recycle", () => {
  const p = project(
    [block("f", "Feed", { flows: { A: -1 } }), block("p", "Product")],
    [stream("s", "f", "p")],
  );
  assert.equal(calculate(p).p.status, "incomplete");
});
test("stream conditions survive import and export without affecting material results", () => {
  const p = project(
    [feed, block("p", "Product")],
    [
      {
        ...stream("s", "f", "p"),
        conditions: { temperature: 25, pressure: 1.01325, phase: "liquid" },
      },
    ],
  );
  const roundtrip = projectSchema.parse(JSON.parse(JSON.stringify(p)));
  assert.deepEqual(roundtrip, p);
  near(calculate(roundtrip).p.total, 100);
});
