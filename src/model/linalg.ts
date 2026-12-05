/** Minimal dense linear algebra for the stability model. No dependencies. */

export type Vec = number[];
export type Mat = number[][]; // row-major, Mat[i][j] = row i, column j

export function matVec(A: Mat, x: Vec): Vec {
  return A.map(row => {
    if (row.length !== x.length) throw new Error(`matVec: ${row.length} columns vs vector of ${x.length}`);
    let s = 0;
    for (let j = 0; j < row.length; j++) s += row[j] * x[j];
    return s;
  });
}

/** Aᵀ y without materialising the transpose. */
export function matTVec(A: Mat, y: Vec): Vec {
  if (A.length !== y.length) throw new Error(`matTVec: ${A.length} rows vs vector of ${y.length}`);
  const n = A[0]?.length ?? 0;
  const out = new Array(n).fill(0);
  for (let i = 0; i < A.length; i++) for (let j = 0; j < n; j++) out[j] += A[i][j] * y[i];
  return out;
}

export const add = (a: Vec, b: Vec): Vec => a.map((v, i) => v + b[i]);
export const sub = (a: Vec, b: Vec): Vec => a.map((v, i) => v - b[i]);
export const hadamard = (a: Vec, b: Vec): Vec => a.map((v, i) => v * b[i]);
export const dot = (a: Vec, b: Vec): number => a.reduce((s, v, i) => s + v * b[i], 0);

export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
/** dσ/dz = σ(z)(1 − σ(z)) */
export const sigmoidPrime = (z: number) => {
  const s = sigmoid(z);
  return s * (1 - s);
};

/**
 * Lanczos approximation of Γ(x) for x > 0 (g = 7, n = 9).
 * Accurate to ~1e-13 over the range we use (1 < x < 4).
 */
export function gamma(x: number): number {
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x));
  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a;
}

/** Composite Simpson's rule, n even. Used only to cross-check closed forms in tests. */
export function simpson(f: (t: number) => number, a: number, b: number, n = 2000): number {
  if (n % 2) n++;
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
  return (s * h) / 3;
}

/** Standard normal quantile (Acklam's rational approximation, |error| < 1.2e-9). */
export function normInv(p: number): number {
  if (p <= 0 || p >= 1) throw new Error('normInv: p must be in (0,1)');
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > 1 - pl) return -normInv(1 - p);
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
