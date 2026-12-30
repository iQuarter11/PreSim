import { z } from "zod";
/** The project's driving goal: what it is for, its battery limits, and its targets. */
export const goalMetrics = [
  "purity",
  "yield",
  "conversion",
  "recovery",
  "production rate",
  "efficiency",
  "other",
] as const;
export const briefSchema = z
  .object({
    mission: z.string().max(1000).optional(),
    /** Materials crossing the battery limit into the process. */
    inputs: z.array(z.string().min(1).max(200)).max(20).optional(),
    /** Materials crossing the battery limit out of the process. */
    outputs: z.array(z.string().min(1).max(200)).max(20).optional(),
    goals: z
      .array(
        z
          .object({
            metric: z.enum(goalMetrics),
            target: z.string().min(1).max(200),
          })
          .strict(),
      )
      .max(20)
      .optional(),
  })
  .strict();
export type Brief = z.infer<typeof briefSchema>;
export const untitled = "Untitled process";
export function briefStarted(name: string, brief?: Brief) {
  return (
    name.trim() !== "" &&
    name !== untitled &&
    !!(brief?.mission?.trim() || brief?.goals?.length)
  );
}
/** Splits a comma- or line-separated list typed by a student. */
export function parseList(text: string) {
  return text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** What the model must return: a proposed title-and-goal sheet for the student to review. */
export const proposedBriefSchema = z
  .object({
    title: z.string().min(1).max(120),
    brief: briefSchema,
  })
  .strict();
