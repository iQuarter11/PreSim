import { Block, Project } from "../lib/model";
import { separationOutletCount } from "../lib/outlets";
export default function UnitPreview({
  block,
  project,
}: {
  block: Block;
  project: Project;
}) {
  const inlet = project.streams
    .filter((s) => s.target === block.id)
    .map((s) => s.name);
  const outlets = project.streams
    .filter((s) => s.source === block.id)
    .map((s) => s.name);
  return (
    <figure className="unit-visual" aria-label={`${block.kind} block preview`}>
      <div className="preview-inlet">
        {block.kind !== "Feed" && (
          <>
            <span>
              {inlet.join(", ") ||
                (block.kind === "Mixer" ? "2+ inlet streams" : "Inlet")}
            </span>{" "}
            →
          </>
        )}
      </div>
      <div className="unit-preview-card">
        {block.kind === "Separation" && (
          <div className="preview-ports">
            {Array.from(
              { length: Math.min(separationOutletCount(project, block.id), 6) },
              (_, i) => i + 1,
            )
              .filter((port) => port % 2 === 1)
              .map((port) => (
                <span key={port}>↑ Out {port}</span>
              ))}
          </div>
        )}
        <small>{block.kind.toUpperCase()}</small>
        <strong>{block.name}</strong>
        <span className="muted">Block flow diagram</span>
        {block.kind === "Separation" && (
          <div className="preview-ports bottom">
            {Array.from(
              { length: Math.min(separationOutletCount(project, block.id), 6) },
              (_, i) => i + 1,
            )
              .filter((port) => port % 2 === 0)
              .map((port) => (
                <span key={port}>Out {port} ↓</span>
              ))}
          </div>
        )}
      </div>
      <div className="preview-outlet">
        {block.kind !== "Product" && (
          <>
            → <span>{outlets.join(", ") || "Outlet"}</span>
          </>
        )}
      </div>
    </figure>
  );
}
