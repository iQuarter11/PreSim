import { populateOutlets } from "./outlets";
import { z } from "zod";
import { calculate, Project, Block } from "./model";
export const guidanceSchema = z
  .object({
    explanation: z.string().min(1).max(3000),
    questions: z.array(z.string().max(500)).max(3),
    nextSteps: z.array(z.string().max(500)).max(5),
  })
  .strict();
const labels: Record<string, string> = {
  basis: "Flow / composition basis",
  total: "Total flow",
  composition: "Composition fractions",
  flows: "Component flows",
  components: "Declared components",
  outletCount: "Number of outlets",
  recoveries: "Component recoveries",
  splits: "Split fractions",
  splitRatios: "Split ratios",
  outletTotals: "Outlet totals",
  outletFlows: "Outlet component flows",
  outletPurities: "Outlet purities",
  outletSplits: "Overall outlet fractions",
  stoichiometry: "Stoichiometric coefficients",
  reactant: "Conversion-basis reactant",
  conversion: "Conversion",
  extent: "Reaction extent (mol/h)",
  temperature: "Recorded temperature (°C)",
  pressure: "Recorded pressure (bar absolute)",
  pressureDrop: "Pressure drop (bar)",
  duty: "Declared duty (kW)",
  utility: "Utility",
  phase: "Declared phase",
  thermalMode: "Heating/cooling mode",
  purityGoals: "Purity goals",
  separationMethod: "Separation method",
  catalyst: "Catalyst declaration",
  assumedValues: "Values you chose as assumptions",
};
export function readableSpecifications(block: Block, project: Project) {
  const name = (key: string) =>
    project.streams.find((s) => s.id === key)?.name || key;
  const format = (value: unknown): string =>
    Array.isArray(value)
      ? value.map(format).join(", ")
      : value && typeof value === "object"
        ? Object.entries(value)
            .map(([key, val]) => `${name(key)}: ${format(val)}`)
            .join("; ")
        : String(value);
  const assumedLabel = (key: string) => {
    const [field, component, outlet] = key.split(".");
    return field === "recoveries"
      ? `Recovery of ${component} to ${name(outlet)}`
      : labels[field] || field;
  };
  return Object.entries(block.spec)
    .filter(([, v]) => v !== undefined)
    .map(([field, value]) => ({
      label:
        field === "temperature" && block.kind === "Heating/Cooling"
          ? "Target outlet temperature (°C)"
          : labels[field] || field,
      value:
        field === "assumedValues"
          ? Object.entries(value as Record<string, string>)
              .map(([key, note]) => `${assumedLabel(key)}: ${note}`)
              .join("; ")
          : format(value),
    }));
}
export function specificationReport(project: Project, id: string) {
  project = populateOutlets(project);
  const block = project.blocks.find((b) => b.id === id);
  if (!block) throw Error("Unit operation not found.");
  const results = calculate(project),
    result = results[id];
  const ins = project.streams.filter((s) => s.target === id),
    outs = project.streams.filter((s) => s.source === id);
  const materialKnown = !!result.flows;
  const questionsToResolve =
    result.status === "calculated"
      ? []
      : block.kind === "Feed"
        ? [
            ...(!block.spec.components?.length &&
            !Object.keys(block.spec.flows || {}).length &&
            !Object.keys(block.spec.composition || {}).length
              ? ["Which components are present in this feed?"]
              : []),
            "What explicit component flows or total flow and composition will you use?",
          ]
        : [
            "What information can you supply to resolve the application validation message above?",
          ];
  const requiredNextSteps =
    result.status === "calculated"
      ? [
          "The supported material balance is complete. Outlet streams may remain open; a downstream destination is optional.",
        ]
      : [
          result.message,
          ...(result.unresolved?.length
            ? [
                `Supply independent information for ${result.unresolved.join(", ")}.`,
              ]
            : []),
        ];
  return {
    blockId: id,
    questionsToResolve,
    requiredNextSteps,
    temperatureMeaning:
      block.kind === "Heating/Cooling"
        ? "spec.temperature is the target OUTLET temperature, never an inlet temperature."
        : "Recorded unit/feed condition, not a predicted state.",
    materialResults: materialKnown
      ? {
          flows: result.flows,
          total: result.total,
          composition: result.composition,
          basis: result.basis,
        }
      : undefined,
    name: block.name,
    kind: block.kind,
    outletPolicy:
      "Outlet streams populate automatically. No downstream block is required for material completeness.",
    connectionRequirements: {
      Feed: "No inlet; exactly one material outlet.",
      Mixer: "At least two material inlets; exactly one outlet.",
      Splitter: "Exactly one inlet; at least two outlets.",
      Separation:
        "Exactly one inlet; configured outlet streams populate automatically and may remain open.",
      Reaction: "Exactly one material inlet and one outlet.",
      "Heating/Cooling": "Exactly one material inlet and one outlet.",
      Product: "Exactly one inlet; no outgoing material stream.",
    }[block.kind],
    status: result.status,
    dof: result.dof,
    reason: result.message,
    specified: readableSpecifications(block, project),
    unresolved: result.unresolved || [],
    warnings: result.warnings || [],
    inlets: ins.map((s) => ({
      name: s.name,
      from: project.blocks.find((b) => b.id === s.source)?.name,
      status: results[s.id]?.status || "unresolved",
      flows: results[s.id]?.flows,
      basis: results[s.id]?.basis,
      recordedConditions: results[s.id]?.conditions || {},
    })),
    outlets: outs.map((s) => ({
      name: s.name,
      to:
        project.blocks.find((b) => b.id === s.target)?.name ||
        "Open outlet (no destination required)",
    })),
    materialDetermined: !!result.flows,
  };
}
