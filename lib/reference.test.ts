import { test } from "node:test";
import assert from "node:assert/strict";
import { calculate, empty, Project, Block, projectSchema } from "./model";
const b = (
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
const edge = (id: string, source: string, target: string) => ({
  id,
  name: id,
  source,
  target,
});
const near = (a: number | undefined, v: number) =>
  assert.ok(a !== undefined && Math.abs(a - v) < 1e-7, `${a} != ${v}`);
function line(
  kind: Block["kind"],
  spec: Partial<Block["spec"]> = {},
  feedSpec: Partial<Block["spec"]> = { flows: { A: 80, B: 20 } },
): Project {
  return {
    ...empty,
    blocks: [
      b("feed", "Feed", feedSpec),
      b("unit", kind, spec),
      b("product", "Product"),
    ],
    streams: [edge("in", "feed", "unit"), edge("out", "unit", "product")],
  };
}
function separator(spec: Partial<Block["spec"]> = {}): Project {
  return {
    ...empty,
    blocks: [
      b("feed", "Feed", { flows: { A: 80, B: 20 } }),
      b("unit", "Separation", spec),
      b("p", "Product"),
      b("q", "Product"),
    ],
    streams: [
      edge("in", "feed", "unit"),
      edge("left", "unit", "p"),
      edge("right", "unit", "q"),
    ],
  };
}
test("feed C component DOF is rank-based; C−1 fractions close the feed", () => {
  const p = line(
    "Product",
    {},
    { components: ["A", "B", "C"], total: 100, composition: { A: 0.8 } },
  );
  assert.equal(calculate(p).feed.dof, 1);
  p.blocks[0].spec.composition = { A: 0.8, B: 0.1 };
  near(calculate(p).in.flows?.C, 10);
  p.blocks[0].spec = { basis: "kg/h", components: ["A", "B", "C"] };
  assert.equal(calculate(p).feed.dof, 3);
});
test("feed rejects duplicate declared identities and invalid conditions", () => {
  for (const spec of [
    { components: ["A", "A"], flows: { A: 2 } },
    { flows: { A: 2 }, temperature: -274 },
    { flows: { A: 2 }, pressure: 0 },
  ])
    assert.equal(calculate(line("Product", {}, spec)).feed.status, "invalid");
});
test("zero total has undefined composition", () => {
  const r = calculate(line("Product", {}, { flows: { A: 0, B: 0 } }));
  assert.equal(r.in.composition, undefined);
  assert.match(r.in.warnings!.join(" "), /undefined/);
});
test("splitter ratios 3:7 close one independent split DOF", () => {
  const p = separator({ splitRatios: { left: 3, right: 7 } });
  p.blocks[1].kind = "Splitter";
  const r = calculate(p);
  assert.equal(r.unit.status, "calculated");
  near(r.left.total, 30);
  near(r.right.total, 70);
});
test("splitter outlet flow specifications are checked against fractions", () => {
  const p = separator({ splits: { left: 0.3 }, outletTotals: { right: 60 } });
  p.blocks[1].kind = "Splitter";
  assert.equal(calculate(p).unit.status, "invalid");
});
test("separation initial DOF is C(N−1), independent rank ignores redundant recovery", () => {
  const p = separator();
  assert.equal(calculate(p).unit.dof, 2);
  p.blocks[1].spec.recoveries = {
    A: { left: 0.5, right: 0.5 },
    B: { left: 0.1 },
  };
  const r = calculate(p);
  assert.equal(r.unit.dof, 0);
  assert.equal(r.unit.redundant, 1);
  near(r.left.flows?.A, 40);
  near(r.left.flows?.B, 2);
});
test("separation solves coupled exact purity and total-flow specifications", () => {
  const r = calculate(
    separator({
      outletPurities: { left: { A: 0.9 } },
      outletTotals: { left: 50 },
    }),
  );
  assert.equal(r.unit.status, "calculated");
  near(r.left.flows?.A, 45);
  near(r.left.flows?.B, 5);
  near(r.right.flows?.A, 35);
  near(r.right.flows?.B, 15);
});
test("contradictory separation redundancy is invalid", () => {
  const r = calculate(
    separator({
      recoveries: { A: { left: 0.5, right: 0.6 }, B: { left: 0.1 } },
    }),
  );
  assert.equal(r.unit.status, "invalid");
  assert.match(r.unit.message, /Contradictory/);
});
test("separation rejects nonexistent components and purity on zero flow", () => {
  assert.equal(
    calculate(separator({ recoveries: { unknown: { left: 0.5 } } })).unit
      .status,
    "invalid",
  );
  assert.equal(
    calculate(
      separator({
        outletPurities: { left: { A: 0.9 } },
        outletTotals: { left: 0, right: 100 },
      }),
    ).unit.status,
    "invalid",
  );
});
test("purity goals do not close DOF and are checked after material solution", () => {
  const p = separator({
    purityGoals: [
      { outlet: "left", component: "A", relation: "min", fraction: 0.99 },
    ],
  });
  assert.equal(calculate(p).unit.dof, 2);
  p.blocks[1].spec.recoveries = { A: { left: 0.5 }, B: { left: 0.5 } };
  const r = calculate(p);
  assert.equal(r.unit.status, "calculated");
  assert.match(r.unit.warnings!.join(" "), /not met/);
});
function reaction() {
  const p = line(
    "Reaction",
    { stoichiometry: { A: -1, B: -2, C: 1 }, reactant: "A", conversion: 0.9 },
    { basis: "mol/h", flows: { A: 100, B: 250, I: 10 } },
  );
  p.components = {
    A: { elements: { X: 1 } },
    B: { elements: { Y: 1 } },
    C: { elements: { X: 1, Y: 2 } },
    I: { elements: { Z: 1 } },
  };
  return p;
}
test("reaction validates elements and preserves nonreacting species", () => {
  const r = calculate(reaction());
  assert.equal(r.unit.status, "calculated");
  near(r.out.flows?.A, 10);
  near(r.out.flows?.B, 70);
  near(r.out.flows?.C, 90);
  near(r.out.flows?.I, 10);
});
test("reaction requires positive selected reactant flow and enough co-reactant", () => {
  const p = reaction();
  p.blocks[0].spec.flows = { A: 0, B: 250 };
  assert.equal(calculate(p).unit.status, "invalid");
  p.blocks[0].spec.flows = { A: 100, B: 100 };
  assert.match(calculate(p).unit.message, /Insufficient reactant/);
});
test("element or charge imbalance is invalid; unknown elemental identities remain incomplete", () => {
  const p = reaction();
  p.components!.C.elements = { X: 2, Y: 2 };
  assert.match(calculate(p).unit.message, /element X/);
  p.components!.C.elements = { X: 1, Y: 2 };
  p.components!.C.charge = 1;
  assert.match(calculate(p).unit.message, /charge/);
  delete p.components!.C;
  assert.equal(calculate(p).unit.status, "incomplete");
});
test("reaction conversion and extent consistency is checked", () => {
  const p = reaction();
  p.blocks[1].spec.extent = 80;
  assert.equal(calculate(p).unit.status, "invalid");
  p.blocks[1].spec.extent = 90;
  assert.equal(calculate(p).unit.status, "calculated");
  assert.equal(calculate(p).unit.redundant, 1);
});
test("mass–mole reaction conversion requires explicit molecular weights", () => {
  const p = reaction();
  p.blocks[0].spec = { basis: "kg/h", flows: { A: 0.1, B: 0.25, I: 0.01 } };
  assert.equal(calculate(p).unit.status, "unsupported");
  p.components = {
    A: { molecularWeight: 1, elements: { X: 1 } },
    B: { molecularWeight: 1, elements: { Y: 1 } },
    C: { molecularWeight: 3, elements: { X: 1, Y: 2 } },
    I: { molecularWeight: 1, elements: { Z: 1 } },
  };
  near(calculate(p).out.total, 0.36);
  near(calculate(p).out.flows?.C, 0.27);
});
test("heater 25 to 80 °C preserves material, pressure drop is bar, phase is not predicted", () => {
  const p = line(
    "Heating/Cooling",
    { temperature: 80, pressureDrop: 0.2 },
    { flows: { A: 80, B: 20 }, temperature: 25, pressure: 2, phase: "liquid" },
  );
  const r = calculate(p);
  assert.equal(r.unit.status, "calculated");
  near(r.out.total, 100);
  near(r.out.conditions?.pressure, 1.8);
  assert.equal(r.out.conditions?.phase, undefined);
  assert.equal(r.out.conditions?.temperature, 80);
  assert.equal(r.unit.dof, 0);
});
test("heater rejects impossible pressure, absolute-zero temperatures, and conflicting declarations", () => {
  for (const spec of [
    { pressureDrop: 3 },
    { temperature: -274 },
    { thermalMode: "heating" as const, temperature: 10 },
    { temperature: 80, duty: -5 },
    { pressureDrop: -1 },
  ])
    assert.equal(
      calculate(
        line("Heating/Cooling", spec, {
          flows: { A: 1 },
          temperature: 25,
          pressure: 2,
        }),
      ).unit.status,
      "invalid",
    );
});
test("mixer warns about pressure mismatch and rejects pressure increase", () => {
  const p: Project = {
    ...empty,
    blocks: [
      b("a", "Feed", { flows: { A: 10 }, pressure: 1 }),
      b("b", "Feed", { flows: { A: 20 }, pressure: 2 }),
      b("m", "Mixer"),
      b("p", "Product"),
    ],
    streams: [
      edge("a-in", "a", "m"),
      edge("b-in", "b", "m"),
      edge("out", "m", "p"),
    ],
  };
  assert.match(calculate(p).m.warnings!.join(" "), /pressure mismatch/);
  p.blocks[2].spec.pressure = 1.5;
  assert.equal(calculate(p).m.status, "invalid");
});
test("connection counts distinguish incomplete from invalid", () => {
  assert.equal(calculate(line("Mixer")).unit.status, "incomplete");
  const p = line("Feed");
  assert.equal(calculate(p).unit.status, "invalid");
});
test("v1 kPa imports migrate to v2 bar with engineering values preserved", () => {
  const p = line("Heating/Cooling", { pressureDrop: 20 });
  const legacy = {
    ...p,
    schemaVersion: 1,
    streams: p.streams.map((s) => ({ ...s, conditions: { pressure: 200 } })),
  };
  const current = projectSchema.parse(legacy);
  assert.equal(current.schemaVersion, 2);
  assert.equal(current.blocks[1].spec.pressureDrop, 0.2);
  assert.equal(current.streams[0].conditions?.pressure, 2);
  assert.deepEqual(
    projectSchema.parse(JSON.parse(JSON.stringify(current))),
    current,
  );
});
test("malformed legacy objects return schema errors without migration exceptions", () => {
  for (const value of [
    { schemaVersion: 1, name: "bad", blocks: [null], streams: [] },
    { schemaVersion: 1, name: "bad", blocks: [], streams: [null] },
  ])
    assert.equal(projectSchema.safeParse(value).success, false);
});
test("reactor does not imply unchanged inlet thermal conditions or phase", () => {
  const p = reaction();
  Object.assign(p.blocks[0].spec, {
    temperature: 25,
    pressure: 2,
    phase: "liquid",
  });
  const r = calculate(p);
  assert.equal(r.out.conditions?.temperature, undefined);
  assert.equal(r.out.conditions?.phase, undefined);
});
test("partially specified separator still rejects allocating more material than enters", () => {
  const p = separator({ recoveries: { A: { left: 0.8, right: 0.5 } } });
  assert.equal(calculate(p).unit.status, "invalid");
});
