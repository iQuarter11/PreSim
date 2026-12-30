import type { Block, Project } from "./model";
import {
  populateOutlets,
  outletAssignments,
  separationOutletCount,
} from "./outlets";
export type ConnectionChoice = {
  source: string;
  name: string;
  ports: number[];
};
export function connectAddition(
  project: Project,
  block: Block,
  sourceId?: string,
  port?: number,
  enabled = true,
) {
  project = populateOutlets(project);
  const next = populateOutlets({
    ...project,
    blocks: [...project.blocks, block],
    streams: [...project.streams],
  });
  let choices: ConnectionChoice | undefined;
  let note = "";
  const source = sourceId
    ? project.blocks.find((b) => b.id === sourceId)
    : project.blocks.at(-1);
  if (sourceId && !source)
    throw Error("Requested connection references an unknown block.");
  if (!enabled || !source) return { project: next, choices, note };
  if (block.kind === "Feed") {
    if (sourceId) throw Error("Feed cannot have an incoming material stream.");
    return {
      project: next,
      choices,
      note: "Feed added independently; feeds have no inlet.",
    };
  }
  if (source.kind === "Product") {
    if (sourceId) throw Error("Product has no outgoing material port.");
    return {
      project: next,
      choices,
      note: "Previous block is a Product endpoint; connect the new unit manually.",
    };
  }
  const existing = project.streams.filter((s) => s.source === source.id);
  let sourcePort: number | undefined;
  if (source.kind === "Separation") {
    const used = new Set(
      project.streams
        .filter((s) => s.source === source.id && s.target)
        .map((s) => outletAssignments(project, source.id)[s.id]),
    );
    const ports = Array.from(
      { length: separationOutletCount(project, source.id) },
      (_, i) => i + 1,
    ).filter((i) => !used.has(i));
    if (!ports.length) {
      if (sourceId) throw Error("All separator outlets are connected.");
      return {
        project: next,
        choices,
        note: "Previous separator has no free outlet. Connect the new unit manually.",
      };
    }
    if (ports.length > 1)
      choices = { source: source.id, name: source.name, ports };
    if (port !== undefined && !ports.includes(port))
      throw Error("Selected separator outlet is not available.");
    sourcePort = port ?? (ports.length === 1 ? ports[0] : undefined);
    if (sourcePort === undefined)
      return {
        project: next,
        choices,
        note: `Choose an outlet on ${source.name} to connect the new unit.`,
      };
  } else if (source.kind !== "Splitter" && existing.some((s) => s.target)) {
    if (sourceId)
      throw Error("Requested upstream output already has a stream.");
    return {
      project: next,
      choices,
      note: "Previous output is already connected; no extra branch was added.",
    };
  }
  const open = next.streams.find(
    (s) =>
      s.source === source.id &&
      !s.target &&
      (sourcePort === undefined || s.sourcePort === sourcePort),
  );
  if (open) {
    next.streams = next.streams.map((s) =>
      s.id === open.id ? { ...s, target: block.id } : s,
    );
    note = `Connected ${source.name}${sourcePort ? ` outlet ${sourcePort}` : ""} → ${block.name}.`;
    return { project: next, choices, note };
  }
  let number = 1;
  while (next.streams.some((s) => s.name === `S${number}`)) number++;
  next.streams.push({
    id: crypto.randomUUID(),
    name: `S${number}`,
    source: source.id,
    target: block.id,
    ...(sourcePort !== undefined ? { sourcePort } : {}),
  });
  note = `Connected ${source.name}${sourcePort ? ` outlet ${sourcePort}` : ""} → ${block.name}.`;
  return { project: next, choices, note };
}
