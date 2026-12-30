"use client";
import { actionSchema, Project } from "../lib/model";
import UnitPreview from "./UnitPreview";
import SpecEditor from "./SpecEditor";
import { readableSpecifications } from "../lib/specification-report";
export default function ActionReview({
  action: raw,
  project,
  preview,
  onChange,
}: {
  action: unknown;
  project: Project;
  preview: Project | undefined;
  onChange: (a: unknown) => void;
}) {
  const parsed = actionSchema.safeParse(raw);
  if (!parsed.success || !preview)
    return (
      <p className="invalid">
        This change could not be validated. Cancel and try a more specific
        request.
      </p>
    );
  const action = parsed.data;
  const block =
    action.type === "add"
      ? preview.blocks.at(-1)
      : preview.blocks.find((b) => b.id === action.id);
  if (!block) return null;
  const old =
    action.type === "add"
      ? undefined
      : project.blocks.find((b) => b.id === action.id);
  return (
    <>
      <p className="muted">
        {action.type === "add"
          ? "Add a new unit operation"
          : action.type === "replace"
            ? `Replace ${old?.kind} with ${block.kind}`
            : `Update ${block.name}`}
      </p>
      <UnitPreview block={block} project={preview} />
      {action.type === "add" && (
        <label>
          Block name
          <input
            value={action.name}
            onChange={(e) => onChange({ ...action, name: e.target.value })}
          />
        </label>
      )}
      {action.type !== "replace" ? (
        <SpecEditor
          block={block}
          project={preview}
          value={JSON.stringify(block.spec)}
          onChange={(value) => {
            try {
              onChange({ ...action, spec: JSON.parse(value) });
            } catch {}
          }}
        />
      ) : (
        <dl className="spec-list">
          {readableSpecifications(block, preview).map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}
