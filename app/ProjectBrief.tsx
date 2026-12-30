"use client";
import { useState } from "react";
import { Brief, goalMetrics, parseList, untitled } from "../lib/brief";
type Goal = NonNullable<Brief["goals"]>[number];
/** "What are we working on?" — the title-and-goal sheet at the top of the workspace. */
export default function ProjectBrief({
  name,
  brief,
  onSave,
  editing,
  setEditing,
  aiReady,
}: {
  aiReady: boolean | null;
  name: string;
  brief?: Brief;
  onSave: (name: string, brief: Brief) => boolean;
  editing: boolean;
  setEditing: (editing: boolean) => void;
}) {
  const empty = name === untitled && !brief?.mission && !brief?.goals?.length;
  return (
    <section className="brief-card" aria-label="What are we working on?">
      <div className="eyebrow">WHAT ARE WE WORKING ON?</div>
      {empty ? (
        <button
          type="button"
          className="brief-prompt"
          onClick={() => setEditing(true)}
        >
          <strong>Give your process a title and a goal</strong>
          <span>
            What should it make, what comes in and out, and what purity or yield
            are you aiming for?
          </span>
        </button>
      ) : (
        <div className="brief-summary">
          <div className="brief-heading">
            <h1>{name}</h1>
            <button type="button" onClick={() => setEditing(true)}>
              Edit
            </button>
          </div>
          {brief?.mission && <p className="brief-mission">{brief.mission}</p>}
          <div className="brief-chips">
            {!!brief?.inputs?.length && (
              <span className="chip">
                <b>In</b> {brief.inputs.join(", ")}
              </span>
            )}
            {!!brief?.outputs?.length && (
              <span className="chip">
                <b>Out</b> {brief.outputs.join(", ")}
              </span>
            )}
            {brief?.goals?.map((g, i) => (
              <span className="chip goal" key={i}>
                <b>{g.metric}</b> {g.target}
              </span>
            ))}
          </div>
        </div>
      )}
      {editing && (
        <BriefEditor
          aiReady={aiReady}
          name={name}
          brief={brief}
          onCancel={() => setEditing(false)}
          onSave={(n, b) => {
            if (onSave(n, b)) setEditing(false);
          }}
        />
      )}
    </section>
  );
}

function BriefEditor({
  aiReady,
  name,
  brief,
  onSave,
  onCancel,
}: {
  aiReady: boolean | null;
  name: string;
  brief?: Brief;
  onSave: (name: string, brief: Brief) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(name === untitled ? "" : name);
  const [mission, setMission] = useState(brief?.mission ?? "");
  const [inputs, setInputs] = useState((brief?.inputs ?? []).join(", "));
  const [outputs, setOutputs] = useState((brief?.outputs ?? []).join(", "));
  const [goals, setGoals] = useState<Goal[]>(
    brief?.goals?.length ? brief.goals : [{ metric: "purity", target: "" }],
  );
  const [description, setDescription] = useState("");
  const [filling, setFilling] = useState(false);
  const [fillNote, setFillNote] = useState("");
  async function fillWithAI() {
    setFilling(true);
    setFillNote("");
    try {
      const r = await fetch("/api/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description }),
      });
      const v = await r.json();
      if (!r.ok) throw Error(v.error);
      const b: Brief = v.brief;
      setTitle(v.title);
      setMission(b.mission ?? "");
      setInputs((b.inputs ?? []).join(", "));
      setOutputs((b.outputs ?? []).join(", "));
      setGoals(b.goals?.length ? b.goals : [{ metric: "purity", target: "" }]);
      setFillNote(
        "Filled in from your description. Check every field and correct anything wrong before saving.",
      );
    } catch (e) {
      setFillNote((e as Error).message);
    } finally {
      setFilling(false);
    }
  }
  return (
    <div className="modal-backdrop">
      <form
        className="action-modal brief-editor"
        role="dialog"
        aria-modal="true"
        aria-label="Title and goal sheet"
        onKeyDown={(e) => {
          if (e.key === "Escape") onCancel();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          const kept = goals.filter((g) => g.target.trim());
          onSave(title.trim() || untitled, {
            mission: mission.trim() || undefined,
            inputs: parseList(inputs).length ? parseList(inputs) : undefined,
            outputs: parseList(outputs).length ? parseList(outputs) : undefined,
            goals: kept.length
              ? kept.map((g) => ({ ...g, target: g.target.trim() }))
              : undefined,
          });
        }}
      >
        <h2>What are we working on?</h2>
        <p className="muted">
          You can change this at any time as the design develops.
        </p>
        <div className="brief-ai">
          <label>
            Describe it in your own words (optional)
            <textarea
              className="brief-textarea"
              value={description}
              placeholder="e.g. We need to purify crude glycerol from a biodiesel plant to 99.5% for pharmaceutical use, recovering methanol for reuse."
              onChange={(e) => setDescription(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={!description.trim() || filling || aiReady === false}
            onClick={() => void fillWithAI()}
          >
            {filling ? "Filling in…" : "Fill in the fields with AI"}
          </button>
          {aiReady === false && (
            <span className="muted">
              {" "}
              AI is not set up on this server; fill in the fields below.
            </span>
          )}
          {fillNote && (
            <p className="incomplete" role="status">
              {fillNote}
            </p>
          )}
        </div>
        <label>
          Title
          <input
            autoFocus
            value={title}
            placeholder="e.g. Biodiesel glycerol purification"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          Mission
          <textarea
            className="brief-textarea"
            value={mission}
            placeholder="What should this process do, and why?"
            onChange={(e) => setMission(e.target.value)}
          />
        </label>
        <div className="brief-limits">
          <label>
            What comes in (battery-limit inputs)
            <input
              value={inputs}
              placeholder="crude glycerol, methanol"
              onChange={(e) => setInputs(e.target.value)}
            />
          </label>
          <label>
            What goes out (products and wastes)
            <input
              value={outputs}
              placeholder="USP glycerol, recovered methanol, water"
              onChange={(e) => setOutputs(e.target.value)}
            />
          </label>
        </div>
        <fieldset>
          <legend>Goals</legend>
          {goals.map((g, i) => (
            <div className="goal-row" key={i}>
              <select
                aria-label={`Goal ${i + 1} type`}
                value={g.metric}
                onChange={(e) =>
                  setGoals(
                    goals.map((x, j) =>
                      j === i
                        ? { ...x, metric: e.target.value as Goal["metric"] }
                        : x,
                    ),
                  )
                }
              >
                {goalMetrics.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <input
                aria-label={`Goal ${i + 1} target`}
                value={g.target}
                placeholder="e.g. ≥ 99.5 wt% glycerol"
                onChange={(e) =>
                  setGoals(
                    goals.map((x, j) =>
                      j === i ? { ...x, target: e.target.value } : x,
                    ),
                  )
                }
              />
              <button
                type="button"
                aria-label={`Remove goal ${i + 1}`}
                onClick={() => setGoals(goals.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              setGoals([...goals, { metric: "yield", target: "" }])
            }
          >
            + Add goal
          </button>
        </fieldset>
        <p className="muted">
          Goals are your targets. PreSim records them; it does not check whether
          the process can reach them.
        </p>
        <div className="action-footer">
          <button type="submit" className="primary-button">
            Save title and goals
          </button>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
