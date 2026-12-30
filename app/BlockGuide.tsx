"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Block,
  Project,
  calculate,
  kinds,
  projectSchema,
  specSchema,
} from "../lib/model";
import {
  guidanceSchema,
  specificationReport,
} from "../lib/specification-report";
import { z } from "zod";
import SpecEditor from "./SpecEditor";
import UnitPreview from "./UnitPreview";
import BalanceResult from "./BalanceResult";
const cache = new Map<string, z.infer<typeof guidanceSchema>>();
export default function BlockGuide({
  block,
  project,
  onApply,
  onClose,
  onReview,
  onDelete,
  onReplace,
}: {
  block: Block;
  project: Project;
  onApply: (p: Project) => boolean;
  onClose: () => void;
  onReview: (a: unknown) => void;
  onDelete: () => void;
  onReplace: (kind: Block["kind"]) => void;
}) {
  const [name, setName] = useState(block.name),
    [spec, setSpec] = useState(JSON.stringify(block.spec)),
    [guidance, setGuidance] = useState<z.infer<typeof guidanceSchema> | null>(
      null,
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [request, setRequest] = useState(""),
    [editBusy, setEditBusy] = useState(false),
    [clarification, setClarification] = useState(""),
    [reviewed, setReviewed] = useState("");
  const controller = useRef<AbortController | null>(null);
  const draft = useMemo(
    () =>
      projectSchema.safeParse({
        ...project,
        blocks: project.blocks.map((b) =>
          b.id === block.id
            ? {
                ...b,
                name,
                spec: (() => {
                  try {
                    return JSON.parse(spec);
                  } catch {
                    return {};
                  }
                })(),
              }
            : b,
        ),
      }),
    [project, block.id, name, spec],
  );
  const current = draft.success ? draft.data : project;
  const currentBlock = current.blocks.find((b) => b.id === block.id)!;
  const result = calculate(current)[block.id];
  const report = specificationReport(current, block.id);
  const explain = useCallback(
    async (context: Project, force = false) => {
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      const key = JSON.stringify({ project: context, id: block.id });
      setError("");
      setReviewed(
        JSON.stringify(context.blocks.find((b) => b.id === block.id)?.spec),
      );
      if (!force && cache.has(key)) {
        setGuidance(cache.get(key)!);
        setBusy(false);
        return;
      }
      setBusy(true);
      setGuidance(null);
      try {
        const r = await fetch("/api/guidance", {
          method: "POST",
          signal: abort.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ project: context, blockId: block.id }),
        });
        const body = await r.json();
        if (!r.ok) throw Error(body.error);
        if (abort.signal.aborted) return;
        const advice = guidanceSchema.parse(body.guidance);
        cache.set(key, advice);
        if (cache.size > 100) cache.delete(cache.keys().next().value!);
        setGuidance(advice);
      } catch (e) {
        if (!abort.signal.aborted) setError((e as Error).message);
      } finally {
        if (!abort.signal.aborted) setBusy(false);
      }
    },
    [block.id],
  );
  useEffect(() => {
    const timer = setTimeout(() => {
      void explain(project);
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.current?.abort();
    };
  }, [explain, project]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const stale = reviewed !== JSON.stringify(currentBlock.spec);
  return (
    <div className="modal-backdrop guide-backdrop">
      <section
        className="guide-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Specifications for ${block.name}`}
        onKeyDown={(e) => {
          if (e.key !== "Tab") return;
          const items = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>(
              "button:not([disabled]), input, select, textarea, summary",
            ),
          ).filter((el) => el.getClientRects().length);
          if (!items.length) return;
          if (e.shiftKey && document.activeElement === items[0]) {
            e.preventDefault();
            items.at(-1)!.focus();
          } else if (!e.shiftKey && document.activeElement === items.at(-1)) {
            e.preventDefault();
            items[0].focus();
          }
        }}
      >
        <header className="guide-header">
          <div>
            <div className="eyebrow">UNIT OPERATION WORKSPACE</div>
            <h2>{name || block.kind}</h2>
          </div>
          <button
            type="button"
            autoFocus
            aria-label="Close specifications"
            onClick={onClose}
          >
            Close ×
          </button>
        </header>
        <div className="guide-grid">
          <form
            className="guide-fields"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                specSchema.parse(JSON.parse(spec));
                if (!draft.success)
                  throw Error(
                    draft.error.issues.map((i) => i.message).join(" "),
                  );
                if (onApply(draft.data)) setError("");
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <UnitPreview block={currentBlock} project={current} />
            <label>
              Block name
              <input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            {block.kind === "Mixer" && (
              <p className="muted">
                Drag a feed or process stream onto the mixer block to attach it
                automatically, or use its right and top inlet handles. Connect
                two or more streams; their component flows combine into one
                outlet.
              </p>
            )}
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
            <div className="guide-save">
              <button type="submit" className="primary-button">
                Apply specifications
              </button>
              <button type="button" onClick={onClose}>
                Done
              </button>
            </div>
            <details>
              <summary>Change unit type or remove block</summary>
              <label>
                Replace with
                <select
                  value={block.kind}
                  onChange={(e) => onReplace(e.target.value as Block["kind"])}
                >
                  {kinds.map((kind) => (
                    <option key={kind}>{kind}</option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={onDelete}>
                Delete block and its connections
              </button>
            </details>
          </form>
          <aside className="guide-advice">
            <section className="validation-card">
              <div className="eyebrow">APPLICATION VALIDATION</div>
              <strong className={result.status}>
                {result.status}
                {result.dof !== undefined
                  ? ` · Material DOF ${result.dof}`
                  : ""}
              </strong>
              <p>{report.reason}</p>
              <h3>Currently specified</h3>
              <dl className="spec-list">
                {report.specified.map((item) => (
                  <div key={item.label}>
                    <dt>{item.label}</dt>
                    <dd>{item.value}</dd>
                  </div>
                ))}
              </dl>
              <p className="muted">
                {report.inlets.length} inlet connection(s) ·{" "}
                {report.outlets.length} outlet stream(s), including open
                outlets. These checks and material results are assigned by
                PreSim.
              </p>
            </section>
            <section className="ai-guidance">
              <div className="eyebrow">AI SPECIFICATION COACH</div>
              {busy ? (
                <p role="status">Reviewing this unit’s specifications…</p>
              ) : guidance ? (
                <>
                  <p>{guidance.explanation}</p>
                  {guidance.questions.length > 0 && (
                    <>
                      <h3>Questions to resolve</h3>
                      <ul>
                        {guidance.questions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </>
                  )}
                  {guidance.nextSteps.length > 0 && (
                    <>
                      <h3>Next steps</h3>
                      <ol>
                        {guidance.nextSteps.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ol>
                    </>
                  )}
                </>
              ) : (
                <p className="muted">
                  Use the validation above and fields to complete this unit.
                </p>
              )}
              {stale && (
                <p className="incomplete">
                  Inputs have changed. Refresh guidance to explain the draft
                  values; validation above already reflects them.
                </p>
              )}
              <button
                type="button"
                disabled={busy || !draft.success}
                onClick={() => void explain(current, true)}
              >
                Refresh AI guidance
              </button>
              {error && (
                <p role="alert" className="invalid">
                  {error}
                </p>
              )}
              <h3>Describe a specification change</h3>
              <textarea
                aria-label="Specification change request"
                placeholder="For example: set total flow to 100 kg/h and water fraction to 0.1…"
                value={request}
                onChange={(e) => setRequest(e.target.value)}
              />
              <button
                type="button"
                disabled={editBusy || !request.trim() || !draft.success}
                onClick={async () => {
                  setEditBusy(true);
                  setClarification("");
                  try {
                    const r = await fetch("/api/interpret", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        project: current,
                        selected: block.id,
                        request: `Edit only specifications of block ${block.id} (${block.name}). Preserve other specifications unless explicitly changed. User request: ${request}`,
                      }),
                    });
                    const body = await r.json();
                    if (!r.ok) throw Error(body.error);
                    if (body.clarification)
                      setClarification(body.clarification);
                    else if (
                      body.action?.type === "edit" &&
                      body.action.id === block.id
                    )
                      onReview(body.action);
                    else
                      setClarification(
                        "Describe the specification values to update for this unit. Adding or replacing units uses the main action control.",
                      );
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setEditBusy(false);
                  }
                }}
              >
                {editBusy ? "Preparing edit…" : "Preview proposed edit"}
              </button>
              {clarification && <p role="status">{clarification}</p>}
              <p className="muted">
                AI explains the recorded information and asks for your values.
                It does not choose engineering assumptions or override
                validation. Changes are previewed before applying.
              </p>
            </section>
            <BalanceResult result={result} />
          </aside>
        </div>
      </section>
    </div>
  );
}
