import type { Project } from "./model";
/** Assign legacy streams to stable numbered slots without changing stream IDs. */
export function outletAssignments(
  project: { streams: { id: string; source: string; sourcePort?: number }[] },
  id: string,
) {
  const streams = project.streams.filter((s) => s.source === id);
  const assigned: Record<string, number> = {};
  const used = new Set(
    streams.flatMap((s) => (s.sourcePort ? [s.sourcePort] : [])),
  );
  for (const s of streams) {
    if (s.sourcePort) assigned[s.id] = s.sourcePort;
    else {
      let port = 1;
      while (used.has(port)) port++;
      used.add(port);
      assigned[s.id] = port;
    }
  }
  return assigned;
}
export function separationOutletCount(project: Project, id: string) {
  const b = project.blocks.find((b) => b.id === id);
  return (
    b?.spec.outletCount ??
    Math.max(2, ...Object.values(outletAssignments(project, id)))
  );
}

/** Material outlets exist independently of downstream equipment. IDs remain stable. */
export function populateOutlets(project: Project): Project {
  let streams = [...project.streams];
  const ids = new Set([
    ...project.blocks.map((b) => b.id),
    ...streams.map((s) => s.id),
  ]);
  for (const block of project.blocks) {
    if (block.kind === "Product") continue;
    const multi = block.kind === "Separation" || block.kind === "Splitter";
    const assignments = outletAssignments({ streams }, block.id);
    const count = multi
      ? (block.spec.outletCount ?? Math.max(2, ...Object.values(assignments)))
      : 1;
    if (multi)
      streams = streams.filter(
        (s) =>
          s.source !== block.id || !!s.target || assignments[s.id] <= count,
      );
    for (let port = 1; port <= count; port++) {
      const existing = streams.find(
        (s) => s.source === block.id && (!multi || assignments[s.id] === port),
      );
      if (existing) {
        if (multi)
          streams = streams.map((s) =>
            s.id === existing.id ? { ...s, sourcePort: port } : s,
          );
        continue;
      }
      let id = `${block.id}:outlet:${port}`;
      while (ids.has(id)) id += ":open";
      ids.add(id);
      let number = 1;
      while (streams.some((s) => s.name === `S${number}`)) number++;
      streams.push({
        id,
        name: `S${number}`,
        source: block.id,
        ...(multi ? { sourcePort: port } : {}),
      });
    }
  }
  return { ...project, streams };
}
