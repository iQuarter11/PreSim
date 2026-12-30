"use client";
import NumericMapEditor from "./NumericMapEditor";
import { outletAssignments, separationOutletCount } from "../lib/outlets";
import { Block, Project, calculate } from "../lib/model";
export default function SpecEditor({
  block,
  project,
  value,
  onChange,
}: {
  block: Block;
  project: Project;
  value: string;
  onChange: (s: string) => void;
}) {
  let spec: Record<string, any>;
  try {
    spec = JSON.parse(value);
  } catch {
    return (
      <p className="invalid">
        The specification draft could not be read. Close and reopen this unit.
      </p>
    );
  }
  const set = (key: string, val: unknown) =>
    onChange(JSON.stringify({ ...spec, [key]: val }, null, 2));
  const numeric = (key: string, label: string) => (
    <label key={key}>
      {label}
      <input
        type="number"
        step="any"
        value={spec[key] ?? ""}
        onChange={(e) =>
          set(key, e.target.value === "" ? undefined : Number(e.target.value))
        }
      />
    </label>
  );
  const map = (key: string, label: string) => (
    <NumericMapEditor
      key={key}
      label={label}
      values={spec[key] || {}}
      onChange={(values, names) => {
        if (block.kind === "Feed" && ["composition", "flows"].includes(key))
          onChange(
            JSON.stringify({
              ...spec,
              [key]: values,
              components: [
                ...new Set([
                  ...(spec.components || []),
                  ...Object.keys(spec.flows || {}),
                  ...Object.keys(spec.composition || {}),
                  ...names,
                ]),
              ],
            }),
          );
        else set(key, values);
      }}
      choices={
        ["splitRatios", "outletTotals"].includes(key)
          ? project.streams
              .filter((s) => s.source === block.id)
              .map((s) => ({ id: s.id, name: s.name }))
          : undefined
      }
    />
  );
  const outs = project.streams.filter((s) => s.source === block.id);
  const upstream = calculate(project);
  const components = [
    ...new Set(
      project.streams
        .filter((s) => s.target === block.id)
        .flatMap((s) => Object.keys(upstream[s.id]?.flows || {})),
    ),
  ];
  return (
    <div className="spec-form">
      {block.kind === "Separation" && (
        <fieldset>
          <legend>Material outlets</legend>
          <label>
            Number of outlets (2–100)
            <input
              type="number"
              min="2"
              max="100"
              step="1"
              value={
                spec.outletCount ?? separationOutletCount(project, block.id)
              }
              onChange={(e) =>
                set(
                  "outletCount",
                  e.target.value === "" ? undefined : Number(e.target.value),
                )
              }
            />
          </label>
          <p className="muted">
            Outlet streams populate automatically. They can stay open or connect
            to downstream equipment later.
          </p>
          {outs.length > 0 && (
            <ul>
              {outs.map((out) => (
                <li key={out.id}>
                  Outlet {outletAssignments(project, block.id)[out.id]}:{" "}
                  {out.name}
                </li>
              ))}
            </ul>
          )}
          {outs.some(
            (out) =>
              !!out.target &&
              outletAssignments(project, block.id)[out.id] >
                (spec.outletCount ?? separationOutletCount(project, block.id)),
          ) && (
            <p className="invalid">
              This reduction would remove connected outlets. Disconnect the
              listed streams above that number first; applying will be blocked
              to preserve their data.
            </p>
          )}
        </fieldset>
      )}

      {["Feed", "Mixer", "Separation"].includes(block.kind) && (
        <label>
          Flow / composition basis
          <select
            value={spec.basis || "kg/h"}
            onChange={(e) => set("basis", e.target.value)}
          >
            <option>kg/h</option>
            <option>mol/h</option>
          </select>
        </label>
      )}
      {["Feed", "Mixer", "Reaction", "Separation"].includes(block.kind) && (
        <>
          {numeric("temperature", "Recorded temperature (°C)")}
          {numeric("pressure", "Recorded pressure (bar absolute)")}
        </>
      )}
      {block.kind === "Feed" && (
        <>
          <label>
            Declared component identities (comma separated)
            <input
              defaultValue={(spec.components || []).join(", ")}
              key={block.id + "component-list"}
              placeholder="glycerol, water, methanol, FFAs"
              onBlur={(e) =>
                set(
                  "components",
                  e.target.value.trim()
                    ? e.target.value
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean)
                    : undefined,
                )
              }
            />
          </label>
          {numeric("total", "Total flow")}
          {map("composition", "Composition fractions (0–1)")}
          {map("flows", "Component flows (alternative)")}
        </>
      )}
      {block.kind === "Reaction" && (
        <>
          {map("stoichiometry", "Stoichiometry (reactants negative)")}
          <label>
            Selected reactant
            <input
              value={spec.reactant || ""}
              onChange={(e) => set("reactant", e.target.value)}
            />
          </label>
          {numeric("conversion", "Reactant conversion (0–1)")}
          {numeric("extent", "Alternative reaction extent (mol/h)")}
          <p className="muted">
            Define reaction species elements and optional charges in Component
            definitions. Missing identities remain incomplete.
          </p>
        </>
      )}
      {block.kind === "Splitter" &&
        outs.map((s) => (
          <label key={s.id}>
            {s.name} split fraction
            <input
              type="number"
              step="any"
              value={spec.splits?.[s.id] ?? ""}
              onChange={(e) =>
                set("splits", {
                  ...spec.splits,
                  [s.id]:
                    e.target.value === "" ? undefined : Number(e.target.value),
                })
              }
            />
          </label>
        ))}
      {block.kind === "Separation" && (
        <>
          <p className="muted">
            Provide N−1 fractions for each component. The final outlet is
            inferred by conservation. Physical feasibility is not assessed.
          </p>
          {!components.length && (
            <p>
              Connect and specify the inlet feed to list its components here.
            </p>
          )}
          {components.map((k) => (
            <fieldset key={k}>
              <legend>{k}</legend>
              {outs.map((out) => (
                <label key={out.id}>
                  {out.name} recovery
                  <input
                    type="number"
                    step="any"
                    value={spec.recoveries?.[k]?.[out.id] ?? ""}
                    onChange={(e) =>
                      set("recoveries", {
                        ...spec.recoveries,
                        [k]: {
                          ...spec.recoveries?.[k],
                          [out.id]:
                            e.target.value === ""
                              ? undefined
                              : Number(e.target.value),
                        },
                      })
                    }
                  />
                </label>
              ))}
            </fieldset>
          ))}
        </>
      )}
      {block.kind === "Splitter" && (
        <details>
          <summary>Ratios or exact outlet flows</summary>
          {map("splitRatios", "Outlet-ID ratios (for example 3 and 7)")}
          {map("outletTotals", "Outlet-ID total flows")}
        </details>
      )}
      {block.kind === "Separation" && outs.length > 0 && (
        <details>
          <summary>Exact purities, component flows, and totals</summary>
          <p className="muted">
            All fractions and flows use the selected basis. Extra values are
            checked for consistency.
          </p>
          {outs.map((out) => (
            <fieldset key={out.id}>
              <legend>{out.name}</legend>
              <NumericMapEditor
                label={`Purity fractions in ${out.name}`}
                values={spec.outletPurities?.[out.id] || {}}
                onChange={(values) =>
                  set("outletPurities", {
                    ...spec.outletPurities,
                    [out.id]: values,
                  })
                }
              />
              <label>
                Overall fraction to {out.name}
                <input
                  type="number"
                  step="any"
                  value={spec.outletSplits?.[out.id] ?? ""}
                  onChange={(e) =>
                    set("outletSplits", {
                      ...spec.outletSplits,
                      [out.id]:
                        e.target.value === ""
                          ? undefined
                          : Number(e.target.value),
                    })
                  }
                />
              </label>
              {components.map((component) => (
                <label key={component}>
                  {component} flow to {out.name}
                  <input
                    type="number"
                    step="any"
                    value={spec.outletFlows?.[component]?.[out.id] ?? ""}
                    onChange={(e) =>
                      set("outletFlows", {
                        ...spec.outletFlows,
                        [component]: {
                          ...spec.outletFlows?.[component],
                          [out.id]:
                            e.target.value === ""
                              ? undefined
                              : Number(e.target.value),
                        },
                      })
                    }
                  />
                </label>
              ))}
            </fieldset>
          ))}
          {map("outletTotals", "Exact outlet total flows")}
        </details>
      )}
      {block.kind === "Heating/Cooling" && (
        <>
          <label>
            Declared heating/cooling mode
            <select
              value={spec.thermalMode || ""}
              onChange={(e) => set("thermalMode", e.target.value || undefined)}
            >
              <option value="">Infer from recorded temperatures</option>
              <option value="heating">Heating</option>
              <option value="cooling">Cooling</option>
            </select>
          </label>
          {numeric("temperature", "Outlet temperature (°C), declared")}
          {numeric("pressureDrop", "Pressure drop (bar), declared")}
          {numeric("duty", "Heat duty (kW), user supplied")}
          <label>
            Utility
            <input
              value={spec.utility || ""}
              onChange={(e) => set("utility", e.target.value)}
            />
          </label>
        </>
      )}
      {block.kind !== "Product" && (
        <label>
          Declared outlet phase
          <select
            value={spec.phase || "unknown"}
            onChange={(e) => set("phase", e.target.value)}
          >
            {["unknown", "liquid", "vapor", "solid", "multiphase"].map(
              (phase) => (
                <option key={phase}>{phase}</option>
              ),
            )}
          </select>
        </label>
      )}
    </div>
  );
}
