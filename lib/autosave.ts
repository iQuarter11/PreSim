import { Project, projectSchema } from "./model";
/** Separate from "presim-project:" so the working copy is not listed under Projects. */
export const autosaveKey = "presim-autosave";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** Writes the working project after every change, so a refresh does not lose it. */
export function writeAutosave(
  store: Store,
  project: Project,
  calculations: boolean,
  now = new Date(),
) {
  store.setItem(
    autosaveKey,
    JSON.stringify({
      savedAt: now.toISOString(),
      project: { ...project, calculations },
    }),
  );
}
/**
 * The working project to restore on load, or null when there is nothing
 * worth restoring (no autosave, an empty project, or data that fails validation).
 */
export function readAutosave(
  store: Store,
): { project: Project; calculations: boolean; savedAt: string } | null {
  const raw = store.getItem(autosaveKey);
  if (!raw) return null;
  try {
    const { savedAt, project } = JSON.parse(raw);
    const parsed = projectSchema.parse(project);
    if (!parsed.blocks.length && !parsed.streams.length) return null;
    return {
      project: { ...parsed, id: parsed.id ?? crypto.randomUUID() },
      calculations: parsed.calculations ?? false,
      savedAt: String(savedAt),
    };
  } catch {
    return null;
  }
}
