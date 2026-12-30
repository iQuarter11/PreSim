import type { Result } from "./model";
/** The five states the product spec distinguishes, as shown to students. */
export type DisplayStatus =
  | "calculated"
  | "incomplete"
  | "invalid"
  | "unsupported"
  | "awaiting recalculation";
// The engine reports blocks waiting on unresolved upstream blocks as
// "incomplete" with this message; results-view tests pin the wording.
const awaiting = "Awaiting recalculation";
export function displayStatus(result: Result): DisplayStatus {
  return result.status === "incomplete" && result.message.startsWith(awaiting)
    ? "awaiting recalculation"
    : result.status;
}
/** CSS class for a display status. */
export function statusClass(status: DisplayStatus) {
  return status === "awaiting recalculation" ? "awaiting" : status;
}
/**
 * Splits engine notes into explicit assumptions (shown neutrally) and
 * warnings (shown in amber), so assumptions do not read as problems.
 */
export function splitNotes(warnings: string[] = []) {
  const isAssumption = (w: string) => /\bassum/i.test(w);
  return {
    assumptions: warnings.filter(isAssumption),
    warnings: warnings.filter((w) => !isAssumption(w)),
  };
}
