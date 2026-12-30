import type { Project, Block, Flows, Result } from "./model";
import { populateOutlets } from "./outlets";
import { solveLinear } from "./linear";
type Conditions = NonNullable<Result["conditions"]>;
type Material = {
  flows: Flows;
  basis: "kg/h" | "mol/h";
  conditions: Conditions;
};
const EPS = 1e-8;
class UnitError extends Error {
  constructor(
    public status: Result["status"],
    message: string,
    public dof?: number,
    public unresolved?: string[],
  ) {
    super(message);
  }
}
const invalid = (message: string): never => {
  throw new UnitError("invalid", message);
};
const incomplete = (
  message: string,
  dof?: number,
  unresolved?: string[],
): never => {
  throw new UnitError("incomplete", message, dof, unresolved);
};
const unsupported = (message: string): never => {
  throw new UnitError("unsupported", message);
};
const total = (f: Flows) => Object.values(f).reduce((a, b) => a + b, 0);
function checkConditions(c: Conditions) {
  if (c.temperature !== undefined && c.temperature < -273.15)
    invalid("Temperature cannot be below absolute zero (−273.15 °C).");
  if (c.pressure !== undefined && c.pressure <= 0)
    invalid("Absolute pressure must be positive (bar absolute).");
}
function convert(
  flows: Flows,
  from: Material["basis"],
  to: Material["basis"],
  p: Project,
) {
  if (from === to) return { ...flows };
  return Object.fromEntries(
    Object.entries(flows).map(([k, v]) => {
      const mw = p.components?.[k]?.molecularWeight;
      if (!mw)
        unsupported(
          `Mass–mole conversion needs molecular weight (g/mol) for ${k}, including a representative value for any lumped component.`,
        );
      return [k, from === "kg/h" ? (v * 1000) / mw! : (v * mw!) / 1000];
    }),
  );
}
function equation(n: number, coeff: Record<number, number>, rhs: number) {
  const row = Array(n + 1).fill(0) as number[];
  for (const [k, v] of Object.entries(coeff)) row[Number(k)] = v;
  row[n] = rhs;
  return row;
}
function requireFraction(v: number, label: string) {
  if (v < 0 || v > 1) invalid(`${label} must lie between 0 and 1.`);
}
function solveFeed(b: Block) {
  const s = b.spec;
  const names = s.components || [
    ...new Set([
      ...Object.keys(s.flows || {}),
      ...Object.keys(s.composition || {}),
    ]),
  ];
  if (!names.length)
    incomplete(
      "Declare component identities, then enter total + composition or individual component flows.",
    );
  if (new Set(names).size !== names.length)
    invalid(
      "Component identities must be unique; combine duplicates explicitly.",
    );
  const n = names.length,
    eq: number[][] = [];
  if (s.total !== undefined) {
    if (s.total < 0) invalid("Total flow must be nonnegative.");
    eq.push([...Array(n).fill(1), s.total]);
  }
  for (const [k, v] of Object.entries(s.flows || {})) {
    if (!names.includes(k)) invalid(`Unknown feed component ${k}.`);
    if (v < 0) invalid(`Component flow for ${k} must be nonnegative.`);
    eq.push(equation(n, { [names.indexOf(k)]: 1 }, v));
  }
  for (const [k, w] of Object.entries(s.composition || {})) {
    if (!names.includes(k)) invalid(`Unknown composition component ${k}.`);
    requireFraction(w, `Composition of ${k}`);
    const row = Array(n).fill(-w) as number[];
    row[names.indexOf(k)] += 1;
    eq.push([...row, 0]);
  }
  const fractionSum = Object.values(s.composition || {}).reduce(
    (a, v) => a + v,
    0,
  );
  if (
    fractionSum > 1 + EPS ||
    (Object.keys(s.composition || {}).length === n &&
      Math.abs(fractionSum - 1) > EPS)
  )
    invalid("Composition fractions must sum to 1.");
  if (s.total !== undefined && total(s.flows || {}) > s.total + EPS)
    invalid("Specified component flows exceed the total feed flow.");
  const sol = solveLinear(names, eq);
  if (sol.inconsistent)
    invalid(
      "Conflicting total, composition, or component flow specifications.",
    );
  if (sol.dof)
    incomplete(
      `Feed has ${sol.dof} independent material DOF. Unresolved component flows: ${sol.unresolved.join(", ")}.`,
      sol.dof,
      sol.unresolved,
    );
  if (sol.values.some((v) => v < -EPS))
    invalid("Feed specifications imply negative component flow.");
  return {
    flows: Object.fromEntries(
      names.map((k, i) => [k, Math.max(0, sol.values[i])]),
    ),
    redundant: sol.redundant,
  };
}
function distribute(b: Block, input: Flows, outs: Project["streams"]) {
  const s = b.spec,
    comps = Object.keys(input),
    n = comps.length * outs.length,
    labels = comps.flatMap((k) => outs.map((o) => `${k} → ${o.name}`)),
    index = (k: string, id: string) =>
      comps.indexOf(k) * outs.length + outs.findIndex((o) => o.id === id);
  const equations: number[][] = [];
  let specified = 0;
  const initialDof = comps.length * (outs.length - 1);
  const add = (coeff: Record<number, number>, rhs: number) => {
    equations.push(equation(n, coeff, rhs));
    specified++;
  };
  for (const k of comps)
    equations.push(
      equation(
        n,
        Object.fromEntries(outs.map((o) => [index(k, o.id), 1])),
        input[k],
      ),
    );
  const validOutlet = (id: string) => {
    if (!outs.some((o) => o.id === id))
      invalid(`Specification references inactive outlet ${id}.`);
  };
  const validComp = (k: string) => {
    if (!comps.includes(k))
      invalid(`Specification references unknown inlet component ${k}.`);
  };
  if (b.kind === "Splitter") {
    if (s.recoveries || s.outletFlows || s.outletPurities)
      invalid("Component-specific splits belong in a Separation block.");
    const rows: number[][] = [];
    const push = (id: string, v: number) => {
      validOutlet(id);
      requireFraction(v, "Split fraction");
      const row = Array(outs.length + 1).fill(0) as number[];
      row[outs.findIndex((o) => o.id === id)] = 1;
      row[outs.length] = v;
      rows.push(row);
    };
    for (const [id, v] of Object.entries(s.splits || {})) push(id, v);
    if (s.splitRatios) {
      if (outs.some((o) => s.splitRatios![o.id] === undefined))
        incomplete(
          "Provide a ratio for every outlet.",
          outs.filter((o) => s.splitRatios![o.id] === undefined).length,
        );
      Object.keys(s.splitRatios).forEach(validOutlet);
      const sum = total(s.splitRatios);
      if (Object.values(s.splitRatios).some((v) => v < 0) || sum <= 0)
        invalid(
          "Split ratios must be nonnegative with at least one positive value.",
        );
      outs.forEach((o) => push(o.id, s.splitRatios![o.id] / sum));
    }
    for (const [id, v] of Object.entries(s.outletTotals || {})) {
      if (v < 0) invalid("Outlet totals must be nonnegative.");
      if (total(input) <= EPS) {
        if (v > EPS)
          invalid("Positive outlet flow conflicts with a zero inlet.");
        incomplete(
          "Zero inlet flow does not determine split fractions from outlet totals.",
          outs.length - 1,
        );
      }
      push(id, v / total(input));
    }
    const sol = solveLinear(
      outs.map((o) => o.name),
      [[...Array(outs.length).fill(1), 1], ...rows],
    );
    if (sol.inconsistent || sol.values.some((v) => v < -EPS))
      invalid(
        "Contradictory split fractions, ratios, or outlet flows; all fractions must sum to 1.",
      );
    if (sol.dof)
      incomplete(
        `Splitter needs ${sol.dof} independent split fraction(s). Unresolved outlets: ${sol.unresolved.join(", ")}.`,
        sol.dof,
        sol.unresolved,
      );
    return {
      outlets: Object.fromEntries(
        outs.map((o, j) => [
          o.id,
          Object.fromEntries(
            comps.map((k) => [k, input[k] * Math.max(0, sol.values[j])]),
          ),
        ]),
      ),
      redundant: sol.redundant,
      warnings: [] as string[],
    };
  }
  for (const [k, dist] of Object.entries(s.recoveries || {})) {
    validComp(k);
    for (const [id, v] of Object.entries(dist)) {
      validOutlet(id);
      requireFraction(v, `${k} recovery`);
      add({ [index(k, id)]: 1 }, v * input[k]);
    }
  }
  for (const [k, dist] of Object.entries(s.outletFlows || {})) {
    validComp(k);
    for (const [id, v] of Object.entries(dist)) {
      validOutlet(id);
      if (v < 0) invalid("Outlet component flows must be nonnegative.");
      add({ [index(k, id)]: 1 }, v);
    }
  }
  for (const [id, dist] of Object.entries(s.outletPurities || {})) {
    validOutlet(id);
    for (const [k, w] of Object.entries(dist)) {
      validComp(k);
      requireFraction(w, `${k} purity`);
      const coeff = Object.fromEntries(comps.map((c) => [index(c, id), -w]));
      coeff[index(k, id)] += 1;
      add(coeff, 0);
    }
  }
  for (const [id, v] of Object.entries(s.outletSplits || {})) {
    validOutlet(id);
    requireFraction(v, "Overall outlet split");
    add(
      Object.fromEntries(comps.map((k) => [index(k, id), 1])),
      v * total(input),
    );
  }
  for (const [id, v] of Object.entries(s.outletTotals || {})) {
    validOutlet(id);
    if (v < 0) invalid("Outlet totals must be nonnegative.");
    add(Object.fromEntries(comps.map((k) => [index(k, id), 1])), v);
  }
  for (const k of comps) {
    const explicit = { ...(s.outletFlows?.[k] || {}) };
    for (const [id, v] of Object.entries(s.recoveries?.[k] || {})) {
      if (
        explicit[id] !== undefined &&
        Math.abs(explicit[id] - v * input[k]) > EPS
      )
        invalid("Contradictory recovery and component outlet flow.");
      explicit[id] = v * input[k];
    }
    if (total(explicit) > input[k] + EPS)
      invalid(
        `Contradictory separation constraints allocate more ${k} than enters.`,
      );
  }
  const sol = solveLinear(labels, equations);
  if (sol.inconsistent)
    invalid(
      "Contradictory separation specifications: component balances and exact constraints cannot all hold.",
    );
  if (sol.dof)
    incomplete(
      `Separation has ${sol.dof} of ${initialDof} initial independent material DOF unresolved. Missing constraints for: ${sol.unresolved.join(", ")}. ${Math.max(0, specified - (sol.rank - comps.length))} redundant specification(s).`,
      sol.dof,
      sol.unresolved,
    );
  if (sol.values.some((v) => v < -EPS))
    invalid(
      "Separation specifications imply a negative outlet component flow.",
    );
  const outlets = Object.fromEntries(
    outs.map((o) => [
      o.id,
      Object.fromEntries(
        comps.map((k) => [k, Math.max(0, sol.values[index(k, o.id)])]),
      ),
    ]),
  );
  for (const id of Object.keys(s.outletPurities || {}))
    if (total(outlets[id]) <= EPS)
      invalid("Purity is undefined for a zero-flow outlet.");
  const warnings: string[] = [];
  for (const goal of s.purityGoals || []) {
    validOutlet(goal.outlet);
    validComp(goal.component);
    requireFraction(goal.fraction, "Purity goal");
    const t = total(outlets[goal.outlet]);
    if (t <= EPS)
      warnings.push(
        `Purity goal for ${goal.component} is undefined at zero outlet flow.`,
      );
    else {
      const actual = outlets[goal.outlet][goal.component] / t;
      warnings.push(
        `Goal only: ${goal.component} ${goal.relation} ${goal.fraction} in ${goal.outlet}: ${(goal.relation === "min" ? actual + EPS >= goal.fraction : actual - EPS <= goal.fraction) ? "met" : "not met"}. Goals do not close material DOF.`,
      );
    }
  }
  return { outlets, redundant: sol.redundant, warnings };
}
function react(b: Block, input: Flows, basis: Material["basis"], p: Project) {
  const s = b.spec,
    st = s.stoichiometry,
    a = s.reactant;
  const missing = [
    !st ? "stoichiometry" : "",
    !a ? "conversion-basis reactant" : "",
    s.conversion === undefined && s.extent === undefined
      ? "conversion or reaction extent"
      : "",
  ].filter(Boolean);
  if (missing.length)
    incomplete(
      `Specify ${missing.join(", ")}.`,
      s.conversion === undefined && s.extent === undefined ? 1 : undefined,
      missing,
    );
  if (!st || !a) throw Error("Unreachable");
  if (!(st[a] < 0) || !Object.values(st).some((v) => v > 0))
    invalid(
      "Selected conversion-basis component must be a reactant with negative stoichiometry; at least one product must have positive stoichiometry.",
    );
  if ((input[a] || 0) <= 0)
    invalid("Conversion-basis reactant must have positive inlet flow.");
  if (s.conversion !== undefined) requireFraction(s.conversion, "Conversion");
  if (s.extent !== undefined && s.extent < 0)
    invalid("Reaction extent must be nonnegative (mol/h).");
  const molar = convert(input, basis, "mol/h", p);
  const extent = s.extent ?? (molar[a] * s.conversion!) / -st[a];
  if (
    s.extent !== undefined &&
    s.conversion !== undefined &&
    Math.abs(s.extent - (molar[a] * s.conversion) / -st[a]) >
      EPS * Math.max(1, extent)
  )
    invalid("Conversion and reaction extent are redundant and contradictory.");
  const out = { ...molar };
  for (const [k, v] of Object.entries(st))
    out[k] = (molar[k] || 0) + v * extent;
  if (Object.values(out).some((v) => v < -EPS))
    invalid(
      "Insufficient reactant: requested conversion or extent would produce negative outlet component flow.",
    );
  const species = Object.keys(st).filter((k) => st[k] !== 0);
  const missingMetadata = species.filter(
    (k) =>
      !p.components?.[k]?.elements ||
      !Object.keys(p.components[k].elements!).length,
  );
  if (missingMetadata.length)
    incomplete(
      `Element validation needs explicit elemental composition for ${missingMetadata.join(", ")} in project component definitions. Do not infer molecular identities from labels.`,
      0,
      missingMetadata,
    );
  const elements = [
    ...new Set(species.flatMap((k) => Object.keys(p.components![k].elements!))),
  ];
  for (const el of elements) {
    const sum = species.reduce(
      (acc, k) => acc + st[k] * (p.components![k].elements![el] || 0),
      0,
    );
    if (Math.abs(sum) > EPS)
      invalid(`Stoichiometry does not conserve element ${el}.`);
  }
  const charge = species.reduce(
    (acc, k) => acc + st[k] * (p.components![k].charge || 0),
    0,
  );
  if (Math.abs(charge) > EPS)
    invalid("Stoichiometry does not conserve electrical charge.");
  if (s.catalyst) {
    if (
      s.catalyst.amount !== undefined &&
      (!s.catalyst.units || !s.catalyst.basis)
    )
      incomplete("Catalyst loading requires units and basis.");
    if (s.catalyst.loss)
      unsupported(
        "Catalyst loss requires an explicit material destination and is unsupported in v001.",
      );
    if (
      s.catalyst.arrangement === "carried" &&
      molar[s.catalyst.identity] === undefined
    )
      incomplete(
        "Carried catalyst must be present as an inlet stream component.",
      );
    if (st[s.catalyst.identity])
      invalid(
        "Catalyst must have zero net consumption in the specified reaction.",
      );
  }
  return {
    flows: convert(
      Object.fromEntries(
        Object.entries(out).map(([k, v]) => [k, Math.max(0, v)]),
      ),
      "mol/h",
      basis,
      p,
    ),
    redundant: s.extent !== undefined && s.conversion !== undefined ? 1 : 0,
  };
}
export function calculate(p: Project): Record<string, Result> {
  p = populateOutlets(p);
  const results: Record<string, Result> = {},
    streams: Record<string, Material> = {};
  const pending = new Set(p.blocks.map((b) => b.id));
  const publish = (stream: Project["streams"][number], material: Material) => {
    const conditions = { ...material.conditions, ...stream.conditions };
    checkConditions(conditions);
    for (const key of ["temperature", "pressure"] as const) {
      const incoming = material.conditions[key],
        declared = stream.conditions?.[key];
      if (
        incoming !== undefined &&
        declared !== undefined &&
        Math.abs(incoming - declared) > EPS
      )
        invalid(
          `Conflicting recorded ${key} on stream ${stream.name} and its upstream block.`,
        );
    }
    streams[stream.id] = { ...material, conditions };
  };
  for (let pass = 0; pass < p.blocks.length; pass++)
    for (const b of p.blocks) {
      if (!pending.has(b.id)) continue;
      const ins = p.streams.filter((s) => s.target === b.id),
        outs = p.streams.filter((s) => s.source === b.id);
      if (ins.some((s) => !streams[s.id])) continue;
      pending.delete(b.id);
      const s = b.spec;
      try {
        checkConditions(s);
        if (s.pressureDrop !== undefined && s.pressureDrop < 0)
          invalid("Pressure drop must be nonnegative (bar).");
        if (b.kind === "Feed" && ins.length)
          invalid("Feed cannot have incoming material streams.");
        if (b.kind === "Product" && outs.length)
          invalid("Product is an endpoint and cannot have outgoing streams.");
        if (b.kind !== "Feed" && ins.length === 0)
          incomplete("Connect the required inlet stream(s).");
        if (b.kind === "Mixer" && ins.length < 2)
          incomplete(
            "Mixer requires two or more material inlets; a missing inlet leaves its flow unresolved.",
          );
        if (!["Feed", "Mixer"].includes(b.kind) && ins.length !== 1)
          invalid("This block requires exactly one material inlet.");
        if (
          !["Splitter", "Separation", "Product"].includes(b.kind) &&
          outs.length > 1
        )
          invalid(
            "This block supports exactly one material outlet. Use a Splitter for branching.",
          );
        const basis: Material["basis"] =
          b.kind === "Feed" || b.kind === "Mixer" || b.kind === "Separation"
            ? s.basis
            : streams[ins[0].id].basis;
        const input: Flows = {};
        for (const inlet of ins) {
          const converted = convert(
            streams[inlet.id].flows,
            streams[inlet.id].basis,
            basis,
            p,
          );
          for (const [k, v] of Object.entries(converted))
            input[k] = (input[k] || 0) + v;
        }
        let output = { ...input };
        let conditions: Conditions =
          ins.length === 1 ? { ...streams[ins[0].id].conditions } : {};
        const warnings: string[] = [];
        let redundant = 0;
        let outletFlows: Record<string, Flows> | undefined;
        if (b.kind === "Feed") {
          const feed = solveFeed(b);
          output = feed.flows;
          redundant = feed.redundant;
          conditions = {
            temperature: s.temperature,
            pressure: s.pressure,
            phase: s.phase,
          };
        }
        if (b.kind === "Mixer") {
          const pressures = ins.map((i) => streams[i.id].conditions.pressure);
          const known = pressures.filter((v): v is number => v !== undefined);
          if (known.length > 1 && Math.max(...known) - Math.min(...known) > EPS)
            warnings.push(
              "Inlet pressure mismatch: pressure adjustment may be needed; a mixer cannot raise pressure.",
            );
          if (
            s.pressure !== undefined &&
            known.length &&
            s.pressure > Math.min(...known) + EPS
          )
            invalid(
              "A mixer cannot raise pressure above an inlet pressure; add explicit pressure adjustment outside this material model.",
            );
          conditions = {
            temperature: s.temperature,
            pressure: s.pressure,
            phase: s.phase,
          };
          warnings.push(
            "Outlet temperature and phase are declarations, not predicted mixing properties.",
          );
        }
        if (b.kind === "Reaction") {
          const r = react(b, input, basis, p);
          output = r.flows;
          redundant = r.redundant;
          conditions = {
            temperature: s.temperature,
            pressure: s.pressure,
            phase: s.phase,
          };
          warnings.push(
            "Specified conversion is assumed; it is not predicted from catalyst, kinetics, or operating conditions.",
          );
        }
        if (b.kind === "Splitter" || b.kind === "Separation") {
          const split = distribute(b, input, outs);
          outletFlows = split.outlets;
          redundant = split.redundant;
          warnings.push(...split.warnings);
          if (b.kind === "Separation") {
            conditions = { temperature: s.temperature, pressure: s.pressure };
            warnings.push(
              "Specified separation only: method and phase labels do not establish physical feasibility.",
            );
          } else
            warnings.push(
              "Recorded inlet temperature and pressure are inherited under an explicit no-change assumption.",
            );
        }
        if (b.kind === "Heating/Cooling") {
          const inlet = conditions;
          const delta =
            s.temperature !== undefined && inlet.temperature !== undefined
              ? s.temperature - inlet.temperature
              : undefined;
          const mode =
            s.thermalMode ||
            (delta !== undefined && Math.abs(delta) > EPS
              ? delta > 0
                ? "heating"
                : "cooling"
              : undefined);
          if (
            (delta !== undefined &&
              s.thermalMode === "heating" &&
              delta < -EPS) ||
            (delta !== undefined && s.thermalMode === "cooling" && delta > EPS)
          )
            invalid(
              "Heating/cooling label conflicts with the inlet and target temperatures.",
            );
          if (
            (mode === "heating" && s.duty !== undefined && s.duty < 0) ||
            (mode === "cooling" && s.duty !== undefined && s.duty > 0)
          )
            invalid(
              "Duty sign conflicts with heating/cooling mode; clarify the declaration.",
            );
          if (inlet.temperature === undefined)
            warnings.push(
              "Missing inlet temperature: heating/cooling direction cannot be determined.",
            );
          const drop = s.pressureDrop ?? 0;
          warnings.push(
            s.pressureDrop === undefined
              ? "Explicit assumption: pressure drop is zero bar."
              : "Pressure drop is user specified in bar.",
          );
          const pressure =
            inlet.pressure !== undefined ? inlet.pressure - drop : undefined;
          if (pressure !== undefined && pressure <= 0)
            invalid(
              "Pressure drop produces nonpositive absolute outlet pressure.",
            );
          if (
            s.pressure !== undefined &&
            pressure !== undefined &&
            Math.abs(s.pressure - pressure) > EPS
          )
            invalid(
              "Declared outlet pressure conflicts with inlet pressure minus pressure drop.",
            );
          conditions = {
            temperature: s.temperature,
            pressure: pressure ?? s.pressure,
            phase: s.phase,
          };
          if (!conditions.phase)
            warnings.push(
              "Outlet phase is unknown; the heater does not infer phase change.",
            );
          warnings.push(
            "Thermal completeness is separate from material DOF. Duty and phase are not calculated; temperature/duty consistency is not thermodynamically checked.",
          );
        }
        if (Object.values(output).some((v) => !Number.isFinite(v) || v < -EPS))
          invalid(
            "Material output contains a negative or nonfinite component flow.",
          );
        checkConditions(conditions);
        const staged = outs.map((out) => ({
          out,
          material: {
            flows: outletFlows?.[out.id] || output,
            basis,
            conditions,
          },
        }));
        for (const { out, material } of staged) publish(out, material);
        results[b.id] = {
          status: "calculated",
          message:
            b.kind === "Heating/Cooling"
              ? "Material preserved. Duty and phase are declared inputs only."
              : b.kind === "Separation"
                ? "Exact material constraints solved; physical feasibility is not assessed."
                : "Preliminary steady-state material balance.",
          flows: output,
          basis,
          dof: 0,
          conditions,
          warnings,
          redundant,
          ...(b.kind === "Heating/Cooling"
            ? {
                thermalStatus:
                  s.temperature !== undefined
                    ? "target recorded; required duty uncalculated"
                    : s.duty !== undefined
                      ? "duty only; outlet temperature unknown"
                      : "no thermal target specified",
              }
            : {}),
        };
      } catch (e) {
        for (const out of outs) delete streams[out.id];
        const err =
          e instanceof UnitError
            ? e
            : new UnitError("invalid", (e as Error).message);
        results[b.id] = {
          status: err.status,
          message: err.message,
          dof: err.dof,
          unresolved: err.unresolved,
        };
      }
    }
  // Kahn's residual graph contains cycles and exactly the nodes depending on them.
  const cycleDependent = new Set(p.blocks.map((b) => b.id));
  const indegree = new Map(
    p.blocks.map((b) => [
      b.id,
      p.streams.filter((s) => s.target === b.id).length,
    ]),
  );
  const ready = p.blocks
    .filter((b) => indegree.get(b.id) === 0)
    .map((b) => b.id);
  while (ready.length) {
    const id = ready.pop()!;
    cycleDependent.delete(id);
    for (const edge of p.streams.filter((s) => s.source === id)) {
      if (!edge.target) continue;
      indegree.set(edge.target, indegree.get(edge.target)! - 1);
      if (indegree.get(edge.target) === 0) ready.push(edge.target);
    }
  }
  for (const id of pending)
    results[id] = cycleDependent.has(id)
      ? {
          status: "unsupported",
          message:
            "Calculation depends on a recycle loop. Recycle calculations are unsupported.",
        }
      : {
          status: "incomplete",
          message:
            "Awaiting recalculation: resolve upstream specifications first.",
        };
  for (const [id, s] of Object.entries(streams))
    results[id] = {
      status: "calculated",
      message:
        "Material stream. Conditions are recorded declarations or explicit pressure-drop arithmetic; no thermal prediction.",
      flows: s.flows,
      basis: s.basis,
      conditions: s.conditions,
    };
  for (const r of Object.values(results))
    if (r.flows) {
      r.total = total(r.flows);
      r.composition =
        r.total > EPS
          ? Object.fromEntries(
              Object.entries(r.flows).map(([k, v]) => [k, v / r.total!]),
            )
          : undefined;
      if (r.total <= EPS)
        r.warnings = [
          ...(r.warnings || []),
          "Total flow is zero; composition is undefined.",
        ];
    }
  return results;
}
