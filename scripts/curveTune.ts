/**
 * 곡선 자동 맞춤 (12-17 총괄 지시) — npm run sim:curve [-- --stages 1,2 --n 10]
 * 스테이지마다 STAGE_TUNE 배수 후보 13개를 돌려, GREEDY 봇 승률이 목표에 가깝고 CALM 봇이 거의 다 이기며 별 2개 이상인 값을 고른다.
 * (봇 결과가 시드마다 흔들려서 이분 탐색은 안 맞음 → 격자 탐색.) 결과 줄의 숫자를 stages.ts STAGE_TUNE 에 옮겨 적는다.
 */
import { simulate } from "./simulateBalance";
import { STAGE_TUNE, clearStageCache } from "../src/data/stages";

const TARGET: Record<number, number> = { 1: 95, 2: 85, 3: 75, 4: 70, 5: 72, 6: 65, 7: 65, 8: 60, 9: 60, 10: 55, 11: 50, 12: 45, 13: 50, 14: 48, 15: 42, 16: 40, 17: 42, 18: 40, 19: 35, 20: 32 };
const arg = (k: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : undefined; };
const stages = (arg("--stages") ?? Array.from({ length: 20 }, (_, i) => i + 1).join(",")).split(",").map(Number);
const N = Number(arg("--n") ?? 10);
const MULT = arg("--mult") ? arg("--mult")!.split(",").map(Number) : [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.4, 2.9];

function rate(S: number, policy: "CALM" | "GREEDY", n: number) {
  clearStageCache();
  let w = 0, st = 0, lv = 0;
  for (let k = 0; k < n; k++) {
    const r = simulate(S, policy, "NORMAL", 0.05, undefined, 777 + S + k * 1013);
    if (r.victory) { w++; st += r.stars; lv += r.lives; }
  }
  return { win: (100 * w) / n, star: w ? st / w : 0, lives: w ? lv / w : 0 };
}

for (const S of stages) {
  const base = STAGE_TUNE[S] ?? 1;
  const rows: { t: number; loss: number; g: ReturnType<typeof rate>; c: ReturnType<typeof rate> }[] = [];
  for (const m of MULT) {
    STAGE_TUNE[S] = Math.round(base * m * 1000) / 1000;
    const g = rate(S, "GREEDY", N), c = rate(S, "CALM", Math.max(6, Math.round(N * 0.6)));
    const loss = Math.abs(g.win - TARGET[S]) + Math.max(0, 90 - c.win) * 1.2 + Math.max(0, (S <= 8 ? 2.2 : 2.0) - c.star) * 25;
    rows.push({ t: STAGE_TUNE[S], loss, g, c });
  }
  rows.sort((a, b) => a.loss - b.loss);
  const b = rows[0];
  console.log(`${S}: ${b.t} (was ${base}) | 목표 GREEDY ${TARGET[S]}% → ${b.g.win.toFixed(0)}% ★${b.g.star.toFixed(1)} | CALM ${b.c.win.toFixed(0)}% ★${b.c.star.toFixed(1)} 생명 ${b.c.lives.toFixed(1)} | 차선 ${rows[1].t}(${rows[1].g.win.toFixed(0)}%)`);
}
