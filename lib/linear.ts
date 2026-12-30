/** Gaussian elimination with row scaling; rank determines independent material DOF. */
export function solveLinear(labels: string[], equations: number[][]) {
  const n = labels.length,
    a = equations.map((row) => {
      const scale = Math.max(...row.slice(0, n).map(Math.abs), 1e-30);
      return row.map((v) => v / scale);
    });
  const tolerance = 1e-9,
    pivots: number[] = [];
  let rank = 0;
  for (let col = 0; col < n && rank < a.length; col++) {
    let pivot = rank;
    for (let r = rank + 1; r < a.length; r++)
      if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    if (Math.abs(a[pivot][col]) < tolerance) continue;
    [a[rank], a[pivot]] = [a[pivot], a[rank]];
    const div = a[rank][col];
    a[rank] = a[rank].map((v) => v / div);
    for (let r = 0; r < a.length; r++)
      if (r !== rank) {
        const f = a[r][col];
        a[r] = a[r].map((v, j) => v - f * a[rank][j]);
      }
    pivots.push(col);
    rank++;
  }
  const inconsistent = a.some(
    (row) =>
      row.slice(0, n).every((v) => Math.abs(v) < tolerance) &&
      Math.abs(row[n]) >
        tolerance * Math.max(1, ...equations.map((r) => Math.abs(r[n]))),
  );
  const free = labels.map((_, i) => i).filter((i) => !pivots.includes(i));
  const unresolved = labels.filter(
    (_, i) =>
      free.includes(i) ||
      (pivots.includes(i) &&
        free.some((j) => Math.abs(a[pivots.indexOf(i)][j]) > tolerance)),
  );
  const values = Array(n).fill(0) as number[];
  pivots.forEach((col, r) => (values[col] = a[r][n]));
  return {
    dof: n - rank,
    rank,
    redundant: Math.max(0, equations.length - rank),
    inconsistent,
    unresolved,
    values,
  };
}
