"use client";
import { useMemo, useState } from "react";
import { Block, Project, calculate } from "../lib/model";
import { draftProject } from "../lib/draft";
import { specificationReport } from "../lib/specification-report";
import SpecEditor from "./SpecEditor";
import BalanceResult from "./BalanceResult";
/** Properties of the selected block. Remount (by key) when the saved block changes. */
export default function BlockPanel({
  block,
  project,
  calculating,
  onApply,
  onGuide,
  onDelete,
}: {
  block: Block;
  project: Project;
  calculating: boolean;
  onApply: (p: Project) => boolean;
  onGuide: () => void;
  onDelete: () => void;
}) {
  const savedSpec = JSON.stringify(block.spec);
  const [name, setName] = useState(block.name),
    [spec, setSpec] = useState(savedSpec);
  const draft = useMemo(
    () => draftProject(project, block.id, name, spec),
    [project, block.id, name, spec],
  );
  const current = draft.success ? draft.data : project;
  const currentBlock = current.blocks.find((b) => b.id === block.id)!;
  const changed =
    name !== block.name || JSON.stringify(JSON.parse(spec)) !== savedSpec;
  const result = useMemo(
    () => (calculating ? calculate(project)[block.id] : undefined),
    [calculating, project, block.id],
  );
  const report = useMemo(
    () => specificationReport(project, block.id),
    [project, block.id],
  );
  return (
    <>
      {result && result.status !== "calculated" && (
        <section className={`panel-status ${result.status}`} role="status">
          <strong>
            {result.status}
            {result.dof !== undefined ? ` · Material DOF ${result.dof}` : ""}
          </strong>
          <p>{result.message}</p>
          {!!result.unresolved?.length && (
            <p>Still unresolved: {result.unresolved.join(", ")}</p>
          )}
          {!result.flows && result.warnings?.map((w, i) => <p key={i}>{w}</p>)}
        </section>
      )}
      {result?.flows && <BalanceResult result={result} />}
      <h3>Recorded specifications</h3>
      <dl className="spec-list">
        {report.specified.map((item) => (
          <div key={item.label}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.success) onApply(draft.data);
        }}
      >
        <h3>Edit</h3>
        <label>
          Block name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <SpecEditor
          block={currentBlock}
          project={current}
          value={spec}
          onChange={setSpec}
        />
        {!draft.success && (
          <p className="invalid">
            {draft.error.issues.map((i) => i.message).join(" ")}
          </p>
        )}
        <div className="panel-save">
          {changed && <p className="incomplete">Changes not applied yet.</p>}
          <button
            type="submit"
            className="primary-button"
            disabled={!changed || !draft.success}
          >
            Apply specifications
          </button>
        </div>
      </form>
      <div className="panel-actions">
        <button type="button" onClick={onGuide}>
          Open guided window
        </button>
        <button type="button" onClick={onDelete}>
          Delete block
        </button>
      </div>
    </>
  );
}
