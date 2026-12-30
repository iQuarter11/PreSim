import test from "node:test";
import assert from "node:assert/strict";
import {
  applyReference,
  clearAssumption,
  referenceHelp,
} from "./reference-ranges";
import { calculate, Project, projectSchema } from "./model";

test("every range is ordered and its typical value lies inside it", () => {
  for (const help of Object.values(referenceHelp))
    for (const r of help!.ranges) {
      assert.ok(r.min <= r.typical && r.typical <= r.max, r.situation);
      if (help!.unit.startsWith("fraction"))
        assert.ok(r.max <= 1 && r.min >= 0, r.situation);
    }
});

test("choosing a conversion fills the field and records it as the student's assumption", () => {
  const help = referenceHelp.Reaction!;
  const spec = applyReference(
    { basis: "mol/h", reactant: "A" },
    help,
    help.ranges[2],
  );
  assert.equal(spec.conversion, 0.7);
  assert.match(
    spec.assumedValues!.conversion,
    /Rule of thumb: Moderate first-pass guess .*0\.5–0\.9/,
  );
  assert.equal(spec.reactant, "A", "other fields kept");
});

test("an assumed conversion calculates exactly like a typed one", () => {
  const project = (spec: Project["blocks"][number]["spec"]): Project => ({
    schemaVersion: 2,
    name: "t",
    blocks: [
      {
        id: "f",
        kind: "Feed",
        name: "f",
        position: { x: 0, y: 0 },
        spec: { basis: "mol/h", flows: { A: 100, B: 300 } },
      },
      { id: "r", kind: "Reaction", name: "r", position: { x: 0, y: 0 }, spec },
    ],
    streams: [
      { id: "s", name: "s", source: "f", target: "r" },
      { id: "o", name: "o", source: "r" },
    ],
  });
  const base = {
    basis: "mol/h" as const,
    stoichiometry: { A: -1, B: -1, C: 1 },
    reactant: "A",
  };
  const assumed = applyReference(
    base,
    referenceHelp.Reaction!,
    referenceHelp.Reaction!.ranges[2],
  );
  const typed = { ...base, conversion: 0.7 };
  assert.ok(projectSchema.safeParse(project(assumed)).success);
  // The assumption label is ignored by the engine: identical results either way.
  assert.deepEqual(calculate(project(assumed)), calculate(project(typed)));
  const withElements = (spec: Project["blocks"][number]["spec"]): Project => ({
    ...project(spec),
    components: {
      A: { elements: { X: 1 } },
      B: { elements: { Y: 1 } },
      C: { elements: { X: 1, Y: 1 } },
    },
  });
  const calculated = calculate(withElements(assumed));
  assert.equal(calculated.r.status, "calculated");
  assert.deepEqual(calculated.o.flows, calculate(withElements(typed)).o.flows);
});

test("choosing a recovery needs a component and outlet, and keeps other recoveries", () => {
  const help = referenceHelp.Separation!;
  assert.throws(
    () => applyReference({ basis: "kg/h" }, help, help.ranges[0]),
    /component and an outlet/,
  );
  const spec = applyReference(
    { basis: "kg/h", recoveries: { water: { bottom: 0.9 } } },
    help,
    help.ranges[0],
    { component: "methanol", outlet: "top" },
  );
  assert.deepEqual(spec.recoveries, {
    water: { bottom: 0.9 },
    methanol: { top: 0.99 },
  });
  assert.ok(spec.assumedValues!["recoveries.methanol.top"]);
});

test("pressure drop is filled in bar; clearing the label keeps the value", () => {
  const help = referenceHelp["Heating/Cooling"]!;
  const spec = applyReference({ basis: "kg/h" }, help, help.ranges[0]);
  assert.equal(spec.pressureDrop, 0.5);
  assert.match(spec.assumedValues!.pressureDrop, /0\.3–0\.7 bar\)/);
  const cleared = clearAssumption(spec, "pressureDrop");
  assert.equal(cleared.pressureDrop, 0.5);
  assert.equal(cleared.assumedValues, undefined);
});
