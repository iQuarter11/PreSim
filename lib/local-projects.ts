import { Project, projectSchema } from "./model";
const prefix = "presim-project:";
type Store = Pick<
  Storage,
  "length" | "key" | "getItem" | "setItem" | "removeItem"
>;
export type SavedProject = {
  id: string;
  name: string;
  savedAt: string;
  blocks: number;
};
/** Saving again with the same project ID replaces the earlier copy. */
export function saveLocalProject(
  store: Store,
  project: Project & { id: string },
  now = new Date(),
) {
  store.setItem(
    prefix + project.id,
    JSON.stringify({ savedAt: now.toISOString(), project }),
  );
}
/** Entries that cannot be read are skipped, never deleted. */
export function listLocalProjects(store: Store): SavedProject[] {
  const saved: SavedProject[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (!key?.startsWith(prefix)) continue;
    try {
      const { savedAt, project } = JSON.parse(store.getItem(key)!);
      saved.push({
        id: key.slice(prefix.length),
        name: String(project.name),
        savedAt: String(savedAt),
        blocks: project.blocks.length,
      });
    } catch {}
  }
  return saved.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}
export function loadLocalProject(store: Store, id: string): Project {
  const raw = store.getItem(prefix + id);
  if (!raw) throw Error("That project is no longer saved on this device.");
  return { ...projectSchema.parse(JSON.parse(raw).project), id };
}
export function removeLocalProject(store: Store, id: string) {
  store.removeItem(prefix + id);
}
