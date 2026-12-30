"use client";
import { useState } from "react";
import { Block, calculate, Project } from "../lib/model";
import {
  applyReference,
  clearAssumption,
  referenceHelp,
} from "../lib/reference-ranges";
/** "Don't know a value?" — rule-of-thumb ranges the student can choose from as an assumption. */
export default function ReferenceRanges({
  block,
  project,
  onSpec,
}: {
  block: Block;
  project: Project;
  onSpec: (spec: Block["spec"]) => void;
}) {
  const help = referenceHelp[block.kind];
  const [open, setOpen] = useState(false);
  const outlets = project.streams.filter((s) => s.source === block.id);
  const inlet = project.streams.find((s) => s.target === block.id);
  const inletFlows = inlet ? calculate(project)[inlet.id]?.flows : undefined;
  const components = [
    ...new Set([
      ...Object.keys(inletFlows ?? {}),
      ...Object.keys(project.components ?? {}),
      ...Object.keys(block.spec.recoveries ?? {}),
    ]),
  ];
  const [component, setComponent] = useState("");
  const [outlet, setOutlet] = useState("");
  const [error, setError] = useState("");
  const assumed = Object.entries(block.spec.assumedValues ?? {});
  if (!help && !assumed.length) return null;
  const label = (key: string) => {
    const [field, comp, out] = key.split(".");
    return field === "recoveries"
      ? `Recovery of ${comp} to ${project.streams.find((s) => s.id === out)?.name ?? out}`
      : field === "conversion"
        ? "Conversion"
        : field === "pressureDrop"
          ? "Pressure drop"
          : key;
  };
  return (
    <section className="reference-ranges">
      {!!assumed.length && (
        <div className="your-assumptions">
          <div className="eyebrow">YOUR ASSUMPTIONS</div>
          <ul>
            {assumed.map(([key, note]) => (
              <li key={key}>
                <strong>{label(key)}</strong> — {note}{" "}
                <button
                  type="button"
                  className="link-button"
                  onClick={() => onSpec(clearAssumption(block.spec, key))}
                >
                  Remove label
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {help && !open && (
        <button
          type="button"
          className="dont-know"
          onClick={() => setOpen(true)}
        >
          Don’t know a value? See typical ranges
        </button>
      )}
      {help && open && (
        <div className="reference-card">
          <div className="reference-heading">
            <strong>{help.quantity}</strong>
            <button type="button" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
          <p className="muted">{help.caution}</p>
          {help.field === "recoveries" && (
            <div className="reference-target">
              <label>
                Component
                <select
                  value={component}
                  onChange={(e) => setComponent(e.target.value)}
                >
                  <option value="">Choose a component</option>
                  {components.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label>
                To outlet
                <select
                  value={outlet}
                  onChange={(e) => setOutlet(e.target.value)}
                >
                  <option value="">Choose an outlet</option>
                  {outlets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              {!components.length && (
                <p className="muted">
                  Components appear here once the inlet stream is defined.
                </p>
              )}
            </div>
          )}
          <table>
            <thead>
              <tr>
                <th>Situation</th>
                <th>Range ({help.unit})</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {help.ranges.map((r) => (
                <tr key={r.situation}>
                  <td>{r.situation}</td>
                  <td>
                    {r.min}–{r.max}
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          onSpec(
                            applyReference(
                              block.spec,
                              help,
                              r,
                              help.field === "recoveries"
                                ? { component, outlet }
                                : undefined,
                            ),
                          );
                          setError("");
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    >
                      Use {r.typical}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {error && <p className="invalid">{error}</p>}
          <p className="muted">
            The value goes into the form below as your assumption. Review it,
            then choose Apply specifications.
          </p>
        </div>
      )}
    </section>
  );
}
