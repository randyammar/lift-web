// Port of Enso.BaseControls.Charting.Series.Spline.CubicSpline (natural end conditions: no slope constraints).

/** Thomas algorithm for the tri-diagonal system (TriDiagonalMatrixF.Solve). */
function solveTriDiagonal(a: number[], b: number[], c: number[], d: number[]): number[] {
  const n = d.length;
  const cPrime = new Array<number>(n).fill(0);
  const x = new Array<number>(n).fill(0);
  cPrime[0] = c[0] / b[0];
  x[0] = d[0] / b[0];
  for (let i = 1; i < n; i++) {
    const m = 1 / (b[i] - a[i] * cPrime[i - 1]);
    cPrime[i] = c[i] * m;
    x[i] = (d[i] - a[i] * x[i - 1]) * m;
  }
  for (let i = n - 2; i >= 0; i--) x[i] -= cPrime[i] * x[i + 1];
  return x;
}

/** CubicSpline.FitAndEval(x, y, xs): fits through (x, y) and evaluates at the ascending xs (extrapolating off the ends). */
export function cubicSplineFitAndEval(x: number[], y: number[], xs: number[]): number[] {
  const n = x.length;
  if (n < 2) return xs.map(() => y[0] ?? 0);
  const A = new Array<number>(n).fill(0);
  const B = new Array<number>(n).fill(0);
  const C = new Array<number>(n).fill(0);
  const r = new Array<number>(n).fill(0);

  let dx1 = x[1] - x[0];
  C[0] = 1 / dx1;
  B[0] = 2 * C[0];
  r[0] = (3 * (y[1] - y[0])) / (dx1 * dx1);
  for (let i = 1; i < n - 1; i++) {
    dx1 = x[i] - x[i - 1];
    const dx2 = x[i + 1] - x[i];
    A[i] = 1 / dx1;
    C[i] = 1 / dx2;
    B[i] = 2 * (A[i] + C[i]);
    r[i] = 3 * ((y[i] - y[i - 1]) / (dx1 * dx1) + (y[i + 1] - y[i]) / (dx2 * dx2));
  }
  dx1 = x[n - 1] - x[n - 2];
  A[n - 1] = 1 / dx1;
  B[n - 1] = 2 * A[n - 1];
  r[n - 1] = (3 * (y[n - 1] - y[n - 2])) / (dx1 * dx1);

  const k = solveTriDiagonal(A, B, C, r);
  const a: number[] = [];
  const b: number[] = [];
  for (let i = 1; i < n; i++) {
    const dx = x[i] - x[i - 1];
    const dy = y[i] - y[i - 1];
    a.push(k[i - 1] * dx - dy);
    b.push(-k[i] * dx + dy);
  }

  let j = 0;
  return xs.map((xv) => {
    while (j < n - 2 && xv > x[j + 1]) j++;
    const dx = x[j + 1] - x[j];
    const t = (xv - x[j]) / dx;
    return (1 - t) * y[j] + t * y[j + 1] + t * (1 - t) * (a[j] * (1 - t) + b[j] * t);
  });
}

/** DashboardViewModelV2.ComputeSplineSeries(x, y, upsampleBy). */
export function splineSeries(x: number[], y: number[], upsampleBy: number): [number, number][] {
  const n = x.length * upsampleBy;
  const step = (x[x.length - 1] - x[0]) / (n - 1);
  const xs = Array.from({ length: n }, (_, i) => x[0] + i * step);
  const ys = cubicSplineFitAndEval(x, y, xs);
  return xs.map((xv, i) => [xv, ys[i]]);
}
