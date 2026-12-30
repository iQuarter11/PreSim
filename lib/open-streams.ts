import type { Project } from "./model";
import { outletAssignments, separationOutletCount } from "./outlets";
export const openEndpointId = (id: string) => `open-end:${id}`;
/** Presentation-only endpoints are never equipment in the saved process. */
export function openStreamNodes(project: Project) {
  return project.streams
    .filter((s) => !s.target)
    .map((s) => {
      const block = project.blocks.find((b) => b.id === s.source)!;
      const separator = block.kind === "Separation";
      const count = separationOutletCount(project, block.id);
      const port = outletAssignments(project, block.id)[s.id];
      const top = port % 2 === 1;
      const group = top ? Math.ceil(count / 2) : Math.floor(count / 2);
      const width = Math.max(170, Math.ceil(count / 2) * 56);
      return {
        id: openEndpointId(s.id),
        type: "openOutlet",
        draggable: false,
        position: separator
          ? {
              x:
                block.position.x +
                (Math.ceil(port / 2) / (group + 1)) * width -
                6,
              y: block.position.y + (top ? -110 : 260),
            }
          : {
              x: block.position.x + 300,
              y:
                block.position.y +
                59 +
                (block.kind === "Splitter" ? (port - 1) * 80 : 0),
            },
        data: {
          streamId: s.id,
          direction: separator ? (top ? "bottom" : "top") : "left",
        },
      };
    });
}
/** Attaching equipment consumes the existing outlet, preserving its identity/data. */
export function attachStream(
  project: Project,
  source: string,
  target: string,
  sourcePort?: number,
): Project {
  const endpoint = project.streams.find((s) => openEndpointId(s.id) === source);
  const open =
    endpoint ||
    project.streams.find(
      (s) =>
        s.source === source &&
        !s.target &&
        (sourcePort === undefined || s.sourcePort === sourcePort),
    );
  if (open)
    return {
      ...project,
      streams: project.streams.map((s) =>
        s.id === open.id ? { ...s, target } : s,
      ),
    };
  // Splitters can gain another branch. Other occupied ports remain protected by validation.
  let number = 1;
  while (project.streams.some((s) => s.name === `S${number}`)) number++;
  return {
    ...project,
    streams: [
      ...project.streams,
      {
        id: crypto.randomUUID(),
        name: `S${number}`,
        source,
        target,
        ...(sourcePort ? { sourcePort } : {}),
      },
    ],
  };
}
export function removeBlock(project: Project, id: string): Project {
  return {
    ...project,
    blocks: project.blocks.filter((b) => b.id !== id),
    streams: project.streams
      .filter((s) => s.source !== id)
      .map((s) => (s.target === id ? { ...s, target: undefined } : s)),
  };
}
