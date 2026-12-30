import type { Project } from "./model";
import { separationOutletCount } from "./outlets";
/** Keep automatically added blocks 80 canvas units beyond every existing block. */
export function nextBlockPosition(project: Project, anchorId?: string) {
  if (!project.blocks.length) return { x: 100, y: 100 };
  const width = (id: string) =>
    project.blocks.find((b) => b.id === id)?.kind === "Separation"
      ? Math.max(170, Math.ceil(separationOutletCount(project, id) / 2) * 56)
      : 170;
  const rightmost = project.blocks.reduce((a, b) =>
    a.position.x + width(a.id) >= b.position.x + width(b.id) ? a : b,
  );
  const anchor = project.blocks.find((b) => b.id === anchorId) || rightmost;
  return {
    x: rightmost.position.x + width(rightmost.id) + 80,
    y: anchor.position.y,
  };
}
