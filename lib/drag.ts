import type { Project } from "./model";
export type Positions = Record<string, { x: number; y: number }>;
/** The project as displayed while blocks are being dragged; streams and open endpoints follow. */
export function withPositions(project: Project, positions: Positions): Project {
  if (!Object.keys(positions).length) return project;
  return {
    ...project,
    blocks: project.blocks.map((b) =>
      positions[b.id] ? { ...b, position: positions[b.id] } : b,
    ),
  };
}
/** The project to commit when a drag ends, or null when no block moved (a plain click). */
export function movedProject(
  project: Project,
  positions: Positions,
): Project | null {
  const moved = project.blocks.some(
    (b) =>
      positions[b.id] &&
      (positions[b.id].x !== b.position.x || positions[b.id].y !== b.position.y),
  );
  return moved ? withPositions(project, positions) : null;
}
