"use client";
/** Design → Material Balance → Energy Balance → PFD. Only the first two exist so far. */
const stages = [
  { name: "Design", detail: "Draw and label", available: true },
  { name: "Material Balance", detail: "Calculate flows", available: true },
  { name: "Energy Balance", detail: "Coming later", available: false },
  { name: "PFD", detail: "Coming later", available: false },
];
export default function StageTracker({
  calculating,
  onChange,
}: {
  calculating: boolean;
  onChange: (calculating: boolean) => void;
}) {
  const current = calculating ? 1 : 0;
  return (
    <nav className="stage-tracker" aria-label="Design stage">
      <div className="eyebrow">STAGE</div>
      <ol>
        {stages.map((s, i) => (
          <li key={s.name}>
            <button
              type="button"
              className={`stage ${i === current ? "current" : ""} ${i < current ? "done" : ""}`}
              disabled={!s.available}
              aria-current={i === current ? "step" : undefined}
              title={s.available ? undefined : `${s.name} is not available yet`}
              onClick={() => onChange(i === 1)}
            >
              <strong>{s.name}</strong>
              <small>{s.detail}</small>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
