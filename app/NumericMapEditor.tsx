"use client";
import { useState } from "react";
export default function NumericMapEditor({
  label,
  values,
  onChange,
  choices,
}: {
  label: string;
  values: Record<string, number>;
  onChange: (v: Record<string, number>, names: string[]) => void;
  choices?: { id: string; name: string }[];
}) {
  const [rows, setRows] = useState(() =>
    Object.entries(values).map(([name, value], id) => ({
      id,
      name,
      value: String(value),
    })),
  );
  const [error, setError] = useState("");
  function update(next: typeof rows) {
    setRows(next);
    const named = next.filter((row) => row.name.trim());
    const duplicate =
      new Set(named.map((row) => row.name.trim())).size !== named.length;
    setError(duplicate ? "Use each component or outlet only once." : "");
    if (!duplicate)
      onChange(
        Object.fromEntries(
          named
            .filter((row) => row.value !== "")
            .map((row) => [row.name.trim(), Number(row.value)]),
        ),
        named.map((row) => row.name.trim()),
      );
  }
  return (
    <fieldset className="numeric-map">
      <legend>{label}</legend>
      {rows.map((row) => (
        <div className="numeric-map-row" key={row.id}>
          {choices ? (
            <select
              aria-label={`${label} outlet`}
              ref={(node) => {
                node?.setCustomValidity(
                  rows.some(
                    (r) => r.id !== row.id && r.name === row.name && row.name,
                  )
                    ? "Each outlet must be unique."
                    : "",
                );
              }}
              value={row.name}
              onChange={(e) =>
                update(
                  rows.map((r) =>
                    r.id === row.id ? { ...r, name: e.target.value } : r,
                  ),
                )
              }
            >
              <option value="">Choose outlet</option>
              {choices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : (
            <input
              aria-label={`${label} component`}
              ref={(node) => {
                node?.setCustomValidity(
                  rows.some(
                    (r) =>
                      r.id !== row.id &&
                      r.name.trim() === row.name.trim() &&
                      row.name.trim(),
                  )
                    ? "Each component must be unique."
                    : "",
                );
              }}
              required={row.value !== ""}
              onBlur={() => update(rows)}
              placeholder="Component name"
              value={row.name}
              onChange={(e) => {
                const name = e.target.value;
                const duplicate = rows.some(
                  (r) =>
                    r.id !== row.id &&
                    r.name.trim() === name.trim() &&
                    name.trim(),
                );
                e.currentTarget.setCustomValidity(
                  duplicate ? "Component names must be unique." : "",
                );
                setRows(
                  rows.map((r) => (r.id === row.id ? { ...r, name } : r)),
                );
              }}
            />
          )}
          <input
            aria-label={`${label} value for ${row.name || "new component"}`}
            placeholder="Value"
            type="number"
            step="any"
            value={row.value}
            onChange={(e) =>
              update(
                rows.map((r) =>
                  r.id === row.id ? { ...r, value: e.target.value } : r,
                ),
              )
            }
          />
          <button
            type="button"
            aria-label={`Remove ${row.name || "row"} from ${label}`}
            onClick={() => update(rows.filter((r) => r.id !== row.id))}
          >
            ×
          </button>
        </div>
      ))}
      {error && <p className="invalid">{error}</p>}
      <button
        type="button"
        onClick={() =>
          setRows([
            ...rows,
            {
              id: Math.max(-1, ...rows.map((r) => r.id)) + 1,
              name: "",
              value: "",
            },
          ])
        }
      >
        + Add {choices ? "outlet" : "component"}
      </button>
      <p className="muted">
        {label.toLowerCase().includes("fraction")
          ? "Enter fractions from 0 to 1. Leave an independent unknown blank."
          : "Leave unknown values blank."}
      </p>
    </fieldset>
  );
}
