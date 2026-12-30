import test from "node:test";
import assert from "node:assert/strict";
import { briefSchema, briefStarted, parseList, untitled } from "./brief";
import { getStartedSteps } from "./get-started";
import { empty, projectSchema } from "./model";
import { example } from "./example";
import { blockDefinitions, matchesSearch } from "./block-definitions";

test("a project brief survives save and reload, and older projects without one still load", () => {
  const withBrief = projectSchema.parse(JSON.parse(JSON.stringify(example)));
  assert.deepEqual(withBrief.brief, example.brief);
  const { brief: _brief, ...older } = example;
  void _brief;
  assert.equal(projectSchema.parse(older).brief, undefined);
});

test("brief validation rejects unknown goal types and fields", () => {
  assert.ok(briefSchema.safeParse({ goals: [{ metric: "purity", target: "≥ 99%" }] }).success);
  assert.ok(!briefSchema.safeParse({ goals: [{ metric: "profit", target: "lots" }] }).success);
  assert.ok(!briefSchema.safeParse({ mission: "x", extra: 1 }).success);
});

test("a title alone does not complete the sheet; a title with a mission or goal does", () => {
  assert.equal(briefStarted(untitled, { mission: "Make glycerol" }), false);
  assert.equal(briefStarted("Glycerol plant", {}), false);
  assert.equal(briefStarted("Glycerol plant", { mission: "Make glycerol" }), true);
  assert.equal(briefStarted("Glycerol plant", { goals: [{ metric: "yield", target: "90%" }] }), true);
});

test("lists typed with commas or new lines are split and trimmed", () => {
  assert.deepEqual(parseList(" methanol, water\n glycerol ,, "), ["methanol", "water", "glycerol"]);
});

test("Get Started steps check off in order as the project develops", () => {
  const done = (p: Parameters<typeof getStartedSteps>[0], calc: boolean) =>
    getStartedSteps(p, calc).map((s) => s.done);
  assert.deepEqual(done({ ...empty }, false), [false, false, false, false]);
  const sketch = projectSchema.parse({
    ...empty,
    blocks: [
      { id: "f", kind: "Feed", name: "Feed", position: { x: 0, y: 0 }, spec: { basis: "kg/h" } },
      { id: "m", kind: "Mixer", name: "Mixer", position: { x: 0, y: 0 }, spec: { basis: "kg/h" } },
    ],
  });
  assert.deepEqual(done(sketch, false), [false, true, false, false]);
  assert.deepEqual(done(example, true), [true, true, true, true]);
});

test("v2 unit names are shown and searchable, while stored kinds are unchanged", () => {
  assert.equal(blockDefinitions.Reaction.label, "Reactor");
  assert.equal(blockDefinitions.Separation.label, "Separator");
  assert.equal(blockDefinitions["Heating/Cooling"].label, "Heat Exchange");
  assert.ok(matchesSearch("Reaction", "react"));
  assert.ok(matchesSearch("Heating/Cooling", "exchange"));
  assert.ok(matchesSearch("Heating/Cooling", "heating"));
  assert.ok(!matchesSearch("Mixer", "separ"));
  assert.ok(matchesSearch("Mixer", ""));
});
