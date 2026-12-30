import { z } from "zod";
import data from "./block-definitions.json";
import { kinds, specSchema } from "./model";
const specField = z.enum(
  Object.keys(specSchema.shape) as [keyof typeof specSchema.shape],
);
const limit = z.object({
  min: z.number().int().nonnegative(),
  max: z.number().int().nonnegative().nullable(),
});
export const blockDefinitionSchema = z
  .object({
    /** Name shown to students; the stored block kind is unchanged. */
    label: z.string().min(1),
    icon: z.string().min(1),
    summary: z.string().min(1),
    connections: z.object({ inlets: limit, outlets: limit }).strict(),
    specifications: z.array(specField),
    assumptions: z.array(z.string().min(1)),
    calculation: z.array(z.string().min(1)).min(1),
  })
  .strict();
export type BlockDefinition = z.infer<typeof blockDefinitionSchema>;
/** One JSON-backed definition per block type, validated when loaded. */
export const blockDefinitions = z
  .record(z.enum(kinds), blockDefinitionSchema)
  .parse(data) as Record<(typeof kinds)[number], BlockDefinition>;
export function describeConnections({
  inlets,
  outlets,
}: BlockDefinition["connections"]) {
  const range = (l: z.infer<typeof limit>, noun: string) =>
    l.max === 0
      ? `no ${noun}s`
      : l.max === null
        ? `${l.min} or more ${noun}s`
        : l.min === l.max
          ? `${l.min} ${noun}${l.min === 1 ? "" : "s"}`
          : `${l.min}–${l.max} ${noun}s`;
  return `${range(inlets, "inlet")}, ${range(outlets, "outlet")}`;
}
/** Matches a library search against the student-facing label or the stored kind. */
export function matchesSearch(kind: (typeof kinds)[number], query: string) {
  const q = query.trim().toLowerCase();
  return (
    !q ||
    kind.toLowerCase().includes(q) ||
    blockDefinitions[kind].label.toLowerCase().includes(q)
  );
}
