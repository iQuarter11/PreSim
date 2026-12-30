"use client";
import { useEffect, useMemo, useState } from "react";
import { PanelDraft, restoreDraft } from "../lib/panel-drafts";
import { Block, Project, calculate } from "../lib/model";
import { draftProject } from "../lib/draft";
import { specificationReport } from "../lib/specification-report";
import SpecEditor from "./SpecEditor";
import ReferenceRanges from "./ReferenceRanges";
import { displayStatus, statusClass } from "../lib/result-view";
import {
  blockDefinitions,
  describeConnections,
} from "../lib/block-definitions";
import BalanceResult from "./BalanceResult";
/** Properties of the selected block. Remount (by key) when the saved block changes. */
export default function BlockPanel({
  block,
  project,
  calculating,
  onApply,
  onGuide,
  onDelete,
  drafts,
  onDraft,
  onDiscard,
}: {
  block: Block;
  project: Project;
  calculating: boolean;
  onApply: (p: Project) => boolean;
  onGuide: () => void;
  onDelete: () => void;
  /** Unapplied edits kept per block, so selecting another block does not lose them. */
  drafts: Record<string, PanelDraft>;
  onDraft: (name: string, spec: string) => void;
  onDiscard: () => void;
}) {
  const savedSpec = JSON.stringify(block.spec);
  const [initial] = useState(() => restoreDraft(drafts, block));
  const [name, setNameState] = useState(initial.name),
    [spec, setSpecState] = useState(initial.spec);
  useEffect(() => {
    // Reported once in the panel, then dropped so the canvas stops flagging it.
    if (initial.stale) onDiscard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [editorKey, setEditorKey] = useState(0);
  const setName = (value: string) => {
    setNameState(value);
    onDraft(value, spec);
  };
  const setSpec = (value: string) => {
    setSpecState(value);
    onDraft(name, value);
  };
  const draft = useMemo(
    () => draftProject(project, block.id, name, spec),
    [project, block.id, name, spec],
  );
  const current = draft.success ? draft.data : project;
  const currentBlock = current.blocks.find((b) => b.id === block.id)!;
  let sameSpec = false;
  try {
    sameSpec = JSON.stringify(JSON.parse(spec)) === savedSpec;
  } catch {}
  const changed = name !== block.name || !sameSpec;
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
        <section
          className={`panel-status ${statusClass(displayStatus(result))}`}
          role="status"
        >
          <strong>
            {displayStatus(result)}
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
      <h3>Your specifications</h3>
      <p className="muted">
        Values you entered. Calculated values appear above.
      </p>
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
        {initial.kept && changed && (
          <p className="incomplete" role="status">
            Your unapplied changes to this block were kept. Apply them or
            discard them.
          </p>
        )}
        {initial.stale && (
          <p className="incomplete" role="status">
            This block changed after you started editing it, so your unapplied
            changes were not restored over the newer values.
          </p>
        )}
        <label>
          Block name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <ReferenceRanges
          block={currentBlock}
          project={current}
          onSpec={(next) => {
            setSpec(JSON.stringify(next));
            // Reload the form fields so they show the chosen value.
            setEditorKey((k) => k + 1);
          }}
        />
        <SpecEditor
          key={editorKey}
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
          {changed && (
            <button
              type="button"
              onClick={() => {
                setNameState(block.name);
                setSpecState(savedSpec);
                onDiscard();
              }}
            >
              Discard changes
            </button>
          )}
        </div>
      </form>
      <details className="block-definition">
        <summary>
          How a {blockDefinitions[block.kind].label} block works
        </summary>
        <p>
          <strong>Connections:</strong>{" "}
          {describeConnections(blockDefinitions[block.kind].connections)}.
        </p>
        <ul>
          {blockDefinitions[block.kind].calculation.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        {blockDefinitions[block.kind].assumptions.map((a) => (
          <p key={a} className="muted">
            Assumption: {a}
          </p>
        ))}
      </details>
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
