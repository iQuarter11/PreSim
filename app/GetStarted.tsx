"use client";
import { useState } from "react";
import { getStartedSteps } from "../lib/get-started";
import type { Project } from "../lib/model";
/** Get Started box on the canvas: the four v2 steps, checked off as the student goes. */
export default function GetStarted({
  project,
  calculating,
  onHide,
  onEditBrief,
}: {
  project: Project;
  calculating: boolean;
  onHide: () => void;
  onEditBrief: () => void;
}) {
  const steps = getStartedSteps(project, calculating);
  const next = steps.findIndex((s) => !s.done);
  // Open while the canvas is nearly empty and a one-line summary once there is
  // a diagram, unless the student has opened or collapsed it themselves.
  const [chosen, setOpen] = useState<boolean | null>(null);
  const open = chosen ?? project.blocks.length < 2;
  if (!open)
    return (
      <section className="get-started compact" aria-label="Get started">
        <span className="eyebrow">GET STARTED</span>
        <span>
          {steps.filter((s) => s.done).length} of 4 done
          {next !== -1 && (
            <>
              {" "}
              · Next: <strong>{steps[next].title}</strong>
            </>
          )}
        </span>
        <button type="button" onClick={() => setOpen(true)}>
          Show steps
        </button>
        <button type="button" onClick={onHide} aria-label="Hide get started">
          Hide
        </button>
      </section>
    );
  return (
    <section className="get-started" aria-label="Get started">
      <div className="get-started-heading">
        <div className="eyebrow">GET STARTED</div>
        <span>
          {project.blocks.length >= 2 && (
            <button type="button" onClick={() => setOpen(false)}>
              Collapse
            </button>
          )}{" "}
          <button type="button" onClick={onHide} aria-label="Hide get started">
            Hide
          </button>
        </span>
      </div>
      <ol>
        {steps.map((s, i) => (
          <li
            key={s.title}
            className={`${s.done ? "done" : ""} ${i === next ? "next" : ""}`}
          >
            <span className="step-mark" aria-hidden="true">
              {s.done ? "✓" : i + 1}
            </span>
            <div>
              <strong>{s.title}</strong>
              {i === next && <p>{s.detail}</p>}
              {i === 0 && i === next && (
                <button
                  type="button"
                  className="link-button"
                  onClick={onEditBrief}
                >
                  Open the title and goal sheet
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>
      {next === -1 && (
        <p className="muted">
          All four steps done. Keep refining specifications until every block is
          calculated.
        </p>
      )}
    </section>
  );
}
