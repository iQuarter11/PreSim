import { populateOutlets, outletAssignments } from "./outlets";
import { z } from "zod";
import { Brief, briefSchema } from "./brief";
export const kinds = [
  "Feed",
  "Reaction",
  "Mixer",
  "Splitter",
  "Separation",
  "Heating/Cooling",
  "Product",
] as const;
const numbers = z.record(z.string().min(1), z.number().finite());
export const conditionSchema = z
  .object({
    temperature: z.number().finite().optional(),
    pressure: z.number().finite().optional(),
    phase: z
      .enum(["liquid", "vapor", "solid", "multiphase", "unknown"])
      .optional(),
  })
  .strict();
export const componentSchema = z
  .object({
    molecularWeight: z.number().positive().optional(),
    elements: z.record(z.string().min(1), z.number().nonnegative()).optional(),
    charge: z.number().optional(),
  })
  .strict();
export const specSchema = z
  .object({
    basis: z.enum(["kg/h", "mol/h"]).default("kg/h"),
    outletCount: z.number().int().min(2).max(100).optional(),
    components: z.array(z.string().min(1)).optional(),
    total: z.number().optional(),
    composition: numbers.optional(),
    flows: numbers.optional(),
    splits: numbers.optional(),
    splitRatios: numbers.optional(),
    outletTotals: numbers.optional(),
    outletFlows: z.record(z.string(), numbers).optional(),
    outletPurities: z.record(z.string(), numbers).optional(),
    outletSplits: numbers.optional(),
    separationMethod: z.string().optional(),
    purityGoals: z
      .array(
        z.object({
          outlet: z.string(),
          component: z.string(),
          relation: z.enum(["min", "max"]),
          fraction: z.number(),
        }),
      )
      .optional(),
    recoveries: z.record(z.string(), numbers).optional(),
    stoichiometry: numbers.optional(),
    reactant: z.string().optional(),
    conversion: z.number().optional(),
    extent: z.number().optional(),
    catalyst: z
      .object({
        identity: z.string(),
        arrangement: z.enum(["retained", "carried"]),
        amount: z.number().nonnegative().optional(),
        units: z.string().optional(),
        basis: z.string().optional(),
        loss: z.number().nonnegative().optional(),
      })
      .strict()
      .optional(),
    temperature: z.number().optional(),
    pressure: z.number().optional(),
    pressureDrop: z.number().optional(),
    thermalMode: z.enum(["heating", "cooling"]).optional(),
    duty: z.number().optional(),
    utility: z.string().optional(),
    phase: z
      .enum(["liquid", "vapor", "solid", "multiphase", "unknown"])
      .optional(),
    /** Fields the student chose as assumptions, with where the value came from. Not used by calculations. */
    assumedValues: z.record(z.string(), z.string().max(300)).optional(),
  })
  .strict();
export const blockSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(kinds),
  position: z.object({ x: z.number(), y: z.number() }),
  spec: specSchema,
});
const currentProjectSchema = z
  .object({
    schemaVersion: z.literal(2),
    id: z.string().optional(),
    calculations: z.boolean().optional(),
    name: z.string(),
    brief: briefSchema.optional(),
    components: z.record(z.string().min(1), componentSchema).optional(),
    blocks: z.array(blockSchema).max(300),
    streams: z.array(
      z.object({
        id: z.string(),
        name: z.string(),
        source: z.string(),
        target: z.string().optional(),
        sourcePort: z.number().int().positive().max(100).optional(),
        conditions: conditionSchema.optional(),
      }),
    ),
  })
  .superRefine((p, c) => {
    const ids = p.blocks.map((b) => b.id);
    if (
      new Set([...ids, ...p.streams.map((s) => s.id)]).size !==
      ids.length + p.streams.length
    )
      c.addIssue({ code: "custom", message: "IDs must be unique" });
    for (const s of p.streams)
      if (
        !ids.includes(s.source) ||
        (s.target !== undefined && !ids.includes(s.target))
      )
        c.addIssue({ code: "custom", message: "Stream endpoints must exist" });
    for (const b of p.blocks.filter((b) => b.kind === "Separation")) {
      const slots = outletAssignments(p, b.id);
      const values = Object.values(slots);
      if (values.some((port) => port > 100))
        c.addIssue({
          code: "custom",
          message: `${b.name}: at most 100 outlets are supported.`,
        });
      if (new Set(values).size !== values.length)
        c.addIssue({
          code: "custom",
          message: `${b.name}: each outlet can have only one material stream.`,
        });
      const removed = p.streams.filter(
        (s) =>
          s.source === b.id &&
          b.spec.outletCount !== undefined &&
          slots[s.id] > b.spec.outletCount &&
          (!!s.target ||
            !!s.conditions ||
            JSON.stringify(b.spec).includes(JSON.stringify(s.id))),
      );
      if (removed.length)
        c.addIssue({
          code: "custom",
          message: `Cannot reduce ${b.name} to ${b.spec.outletCount} outlets: first disconnect or clear specifications on ${removed.map((s) => `${s.name} (outlet ${slots[s.id]})`).join(", ")} first. Existing streams and specifications were retained.`,
        });
    }
  })
  .transform((p) => populateOutlets(p));
// Version 1 recorded pressure and pressure drop in kPa; version 2 uses bar.
export const projectSchema = z.preprocess((raw) => {
  if (
    typeof raw !== "object" ||
    raw === null ||
    !("schemaVersion" in raw) ||
    raw.schemaVersion !== 1
  )
    return raw;
  const p = raw as Record<string, unknown>;
  return {
    ...p,
    schemaVersion: 2,
    blocks: Array.isArray(p.blocks)
      ? p.blocks.map((b) =>
          b && typeof b === "object"
            ? {
                ...b,
                spec: {
                  ...b.spec,
                  ...(typeof b.spec?.pressureDrop === "number"
                    ? { pressureDrop: b.spec.pressureDrop / 100 }
                    : {}),
                },
              }
            : b,
        )
      : p.blocks,
    streams: Array.isArray(p.streams)
      ? p.streams.map((s) =>
          s && typeof s === "object"
            ? {
                ...s,
                ...(s.conditions
                  ? {
                      conditions: {
                        ...s.conditions,
                        ...(typeof s.conditions.pressure === "number"
                          ? { pressure: s.conditions.pressure / 100 }
                          : {}),
                      },
                    }
                  : {}),
              }
            : s,
        )
      : p.streams,
  };
}, currentProjectSchema);
export type Project = {
  schemaVersion: 2;
  /** Identifies the locally saved copy. */
  id?: string;
  /** Whether material balances were enabled when the project was saved. */
  calculations?: boolean;
  name: string;
  /** Title-and-goal sheet: mission, battery-limit inputs/outputs and targets. */
  brief?: Brief;
  components?: Record<string, z.infer<typeof componentSchema>>;
  blocks: Block[];
  streams: {
    id: string;
    name: string;
    source: string;
    target?: string;
    sourcePort?: number;
    conditions?: z.infer<typeof conditionSchema>;
  }[];
};
export type Block = z.infer<typeof blockSchema>;
export type Flows = Record<string, number>;
export const empty: Project = {
  schemaVersion: 2,
  name: "Untitled process",
  blocks: [],
  streams: [],
};
export type Result = {
  status: "incomplete" | "invalid" | "unsupported" | "calculated";
  message: string;
  flows?: Flows;
  basis?: string;
  dof?: number;
  total?: number;
  composition?: Flows;
  conditions?: z.infer<typeof conditionSchema>;
  warnings?: string[];
  redundant?: number;
  unresolved?: string[];
  thermalStatus?: string;
};
export { calculate } from "./engine";
export const actionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("add"),
    kind: z.enum(kinds),
    name: z.string(),
    spec: specSchema.optional(),
    autoConnect: z.boolean().optional(),
    connectFrom: z.string().optional(),
    connectTo: z.string().optional(),
  }),
  z.object({ type: z.literal("edit"), id: z.string(), spec: specSchema }),
  z.object({ type: z.literal("replace"), id: z.string(), kind: z.enum(kinds) }),
]);
