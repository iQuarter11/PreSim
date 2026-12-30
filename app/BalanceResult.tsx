import { Result } from "../lib/model";
import { displayStatus, splitNotes, statusClass } from "../lib/result-view";
export default function BalanceResult({ result }: { result?: Result }) {
  if (!result)
    return (
      <p className="incomplete">
        Resolve upstream specifications to calculate this stream.
      </p>
    );
  const status = displayStatus(result);
  const notes = splitNotes(result.warnings);
  return (
    <section className="balance-result">
      <div className="eyebrow">CALCULATED MATERIAL BALANCE</div>
      <p className={statusClass(status)}>
        {status}
        {result.dof !== undefined ? ` · DOF ${result.dof}` : ""}
      </p>
      {result.flows && (
        <>
          <strong>
            {result.total?.toFixed(3)} {result.basis}
          </strong>
          <table>
            <thead>
              <tr>
                <th>Component</th>
                <th>Flow</th>
                <th>Fraction</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(result.flows).map(([k, v]) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td>{v.toFixed(3)}</td>
                  <td>{result.composition?.[k]?.toFixed(4) || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {result.thermalStatus && (
        <p className="incomplete">Thermal status: {result.thermalStatus}.</p>
      )}
      {result.conditions && (
        <p className="muted">
          Recorded conditions:{" "}
          {result.conditions.temperature !== undefined
            ? `${result.conditions.temperature} °C · `
            : ""}
          {result.conditions.pressure !== undefined
            ? `${result.conditions.pressure.toFixed(4)} bar absolute · `
            : ""}
          {result.conditions.phase || "phase unknown"}. No phase or energy
          model.
        </p>
      )}
      {!!result.redundant && (
        <p className="muted">
          {result.redundant} redundant constraint(s) checked for consistency.
        </p>
      )}
      <p className="muted">{result.message}</p>
      {!!notes.assumptions.length && (
        <div className="assumptions">
          <div className="eyebrow">ASSUMPTIONS</div>
          <ul>
            {notes.assumptions.map((message, i) => (
              <li key={i}>{message}</li>
            ))}
          </ul>
        </div>
      )}
      {notes.warnings.map((message, i) => (
        <p className="incomplete" key={i}>
          {message}
        </p>
      ))}
    </section>
  );
}
