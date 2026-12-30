import type { Block } from "./model";
/**
 * Rule-of-thumb starting values for students who do not yet know a
 * conversion, recovery or pressure drop. They are general preliminary-design
 * heuristics, not data for any particular system: a student chooses one,
 * and it is recorded as that student's assumption. Nothing here is predicted.
 */
export type ReferenceRange = {
  situation: string;
  min: number;
  max: number;
  typical: number;
};
export type ReferenceHelp = {
  field: "conversion" | "recoveries" | "pressureDrop";
  quantity: string;
  unit: string;
  ranges: ReferenceRange[];
  caution: string;
};
const common =
  "Rule-of-thumb starting points for a first-pass balance, not data for your system. Replace them with values from your course, the literature or a simulator when you have them.";
export const referenceHelp: Partial<Record<Block["kind"], ReferenceHelp>> = {
  Reaction: {
    field: "conversion",
    quantity: "Conversion of the selected reactant",
    unit: "fraction 0–1",
    ranges: [
      {
        situation: "Fast, essentially irreversible liquid-phase reaction",
        min: 0.9,
        max: 0.99,
        typical: 0.95,
      },
      {
        situation:
          "Catalysed reaction run close to completion (e.g. biodiesel transesterification)",
        min: 0.95,
        max: 0.99,
        typical: 0.97,
      },
      {
        situation: "Moderate first-pass guess when you know little else",
        min: 0.5,
        max: 0.9,
        typical: 0.7,
      },
      {
        situation:
          "Equilibrium-limited gas-phase synthesis, per pass (e.g. ammonia, methanol)",
        min: 0.15,
        max: 0.3,
        typical: 0.2,
      },
    ],
    caution: `${common} An equilibrium-limited reaction cannot exceed its equilibrium conversion.`,
  },
  Separation: {
    field: "recoveries",
    quantity: "Recovery of a component to the outlet you choose",
    unit: "fraction 0–1",
    ranges: [
      {
        situation: "Distillation: key component to its product",
        min: 0.95,
        max: 0.999,
        typical: 0.99,
      },
      {
        situation: "Absorption or stripping: target component",
        min: 0.9,
        max: 0.99,
        typical: 0.95,
      },
      {
        situation: "Decanter: immiscible liquid phase to its outlet",
        min: 0.9,
        max: 0.99,
        typical: 0.95,
      },
      {
        situation: "Filtration or centrifuge: solids to the cake",
        min: 0.95,
        max: 0.99,
        typical: 0.98,
      },
      {
        situation: "Membrane: permeating component",
        min: 0.8,
        max: 0.95,
        typical: 0.9,
      },
      {
        situation: "Single-stage flash: volatile component to the vapour",
        min: 0.5,
        max: 0.95,
        typical: 0.8,
      },
    ],
    caution: `${common} Recovery depends strongly on how different the components are; a single flash stage is often much less sharp than distillation.`,
  },
  "Heating/Cooling": {
    field: "pressureDrop",
    quantity: "Pressure drop across the exchanger (one side)",
    unit: "bar",
    ranges: [
      { situation: "Liquid service", min: 0.3, max: 0.7, typical: 0.5 },
      { situation: "Gas or vapour service", min: 0.05, max: 0.2, typical: 0.1 },
      {
        situation: "Boiling or condensing service",
        min: 0.02,
        max: 0.1,
        typical: 0.1,
      },
    ],
    caution: common,
  },
};
export function assumptionNote(help: ReferenceHelp, range: ReferenceRange) {
  return (
    `Rule of thumb: ${range.situation} (${range.min}–${range.max} ${help.unit === "bar" ? "bar" : ""}`.trimEnd() +
    ")"
  );
}
type Spec = Block["spec"];
/** Puts a chosen rule-of-thumb value into the spec and records it as the student's assumption. */
export function applyReference(
  spec: Spec,
  help: ReferenceHelp,
  range: ReferenceRange,
  target?: { component: string; outlet: string },
): Spec {
  const note = assumptionNote(help, range);
  if (help.field === "recoveries") {
    if (!target?.component || !target.outlet)
      throw Error("Choose a component and an outlet first.");
    return {
      ...spec,
      recoveries: {
        ...spec.recoveries,
        [target.component]: {
          ...spec.recoveries?.[target.component],
          [target.outlet]: range.typical,
        },
      },
      assumedValues: {
        ...spec.assumedValues,
        [`recoveries.${target.component}.${target.outlet}`]: note,
      },
    };
  }
  return {
    ...spec,
    [help.field]: range.typical,
    assumedValues: { ...spec.assumedValues, [help.field]: note },
  };
}
/** Removes the assumption label; the value itself stays until the student changes it. */
export function clearAssumption(spec: Spec, key: string): Spec {
  const rest = { ...spec.assumedValues };
  delete rest[key];
  return {
    ...spec,
    assumedValues: Object.keys(rest).length ? rest : undefined,
  };
}
