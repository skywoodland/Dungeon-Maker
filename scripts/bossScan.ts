/** 한 판의 STAGE_TUNE × STAGE_HP_TUNE 격자 — npm run sim:boss -- --stage 12 --tune 0.4,0.5 --hp 0.7,0.8,1 --n 20 */
import { simulate } from "./simulateBalance";
import { STAGE_TUNE, clearStageCache } from "../src/data/stages";
import { STAGE_HP_TUNE } from "../src/data/balance";
const arg = (k: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : undefined; };
const S = Number(arg("--stage"));
const tunes = (arg("--tune") ?? "").split(",").map(Number);
const hps = (arg("--hp") ?? "1").split(",").map(Number);
const N = Number(arg("--n") ?? 20);
for (const t of tunes) for (const h of hps) {
  STAGE_TUNE[S] = t; STAGE_HP_TUNE[S] = h; clearStageCache();
  const row: string[] = [];
  for (const policy of ["CALM", "GREEDY"] as const) {
    let w = 0, st = 0;
    for (let k = 0; k < N; k++) { const r = simulate(S, policy, "NORMAL", 0.05, undefined, 4242 + S + k * 977); if (r.victory) { w++; st += r.stars; } }
    row.push(`${policy} ${Math.round((100 * w) / N)}% ★${w ? (st / w).toFixed(1) : "-"}`);
  }
  console.log(`S${S} tune ${t} hp ${h} | ${row.join(" | ")}`);
}
