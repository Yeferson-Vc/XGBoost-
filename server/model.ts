// Evaluates the XGBoost model exported from xgboost.pkl (tools/export_model.py) directly in Bun.
// The model predicts log(1 + Q) for the next month; we return Q in m³/s.
type Tree = [left: number[], right: number[], feat: number[], cond: number[], defLeft: number[]];
interface ModelFile { features: string[]; base_score: number; objective: string; trees: Tree[] }

const model: ModelFile = await Bun.file(new URL('./model.json', import.meta.url)).json();
export const FEATURES = model.features;
export const N_TREES = model.trees.length;

function leaf([left, right, feat, cond, defLeft]: Tree, x: number[]): number {
  let n = 0;
  while (left[n] !== -1) {
    const v = x[feat[n]];
    // XGBoost compares in float32: go left when value < split
    n = Number.isNaN(v) ? (defLeft[n] ? left[n] : right[n]) : Math.fround(v) < cond[n] ? left[n] : right[n];
  }
  return cond[n]; // leaf value is stored in split_conditions
}

export function predictLog(x: number[]): number {
  let s = model.base_score;
  for (const t of model.trees) s += leaf(t, x);
  return Math.fround(s);
}

export interface Inputs {
  q: number; q_lag1: number; q_lag2: number; q_lag3: number; q_lag12: number;
  pr: number; pr_acum1?: number; pr_acum3: number; pr_acum6: number; mes_sig: number;
}

export function buildRow(i: Inputs): number[] {
  const row: Record<string, number> = { ...i, log_q: Math.log1p(i.q), pr_acum1: i.pr_acum1 ?? i.pr } as Record<string, number>;
  return FEATURES.map((f) => Number(row[f]));
}

export const predictQ = (i: Inputs) => Math.max(0, Math.expm1(predictLog(buildRow(i))));
