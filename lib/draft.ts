import { Block, Project, projectSchema } from "./model";
/** Validates unsaved name/specification edits against the whole project. */
export function draftProject(
  project: Project,
  id: Block["id"],
  name: string,
  spec: string,
) {
  let parsed: unknown = {};
  try {
    parsed = JSON.parse(spec);
  } catch {}
  return projectSchema.safeParse({
    ...project,
    blocks: project.blocks.map((b) =>
      b.id === id ? { ...b, name, spec: parsed } : b,
    ),
  });
}
