"use client";
import { useState } from "react";
import { Project, projectSchema } from "../lib/model";
export default function ComponentEditor({
  project,
  onApply,
  onError,
}: {
  project: Project;
  onApply: (p: Project) => void;
  onError: (s: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <details className="component-editor">
      <summary>Component definitions</summary>
      <p className="muted">
        Use exact component labels. Molecular weights are g/mol. Element counts
        and charge are explicit user inputs; missing charge means neutral. These
        definitions validate reactions and enable mass–mole conversions. Lumped
        FFAs need a representative molecular weight before conversion.
      </p>
      <textarea
        aria-label="Project component definitions"
        placeholder={
          '{"water":{"molecularWeight":18.01528,"elements":{"H":2,"O":1},"charge":0}}'
        }
        value={draft ?? JSON.stringify(project.components || {}, null, 2)}
        onChange={(e) => setDraft(e.target.value)}
      />
      <button
        onClick={() => {
          try {
            onApply(
              projectSchema.parse({
                ...project,
                components: JSON.parse(
                  draft ?? JSON.stringify(project.components || {}),
                ),
              }),
            );
            setDraft(null);
          } catch (e) {
            onError(String(e));
          }
        }}
      >
        Apply component definitions
      </button>
    </details>
  );
}
