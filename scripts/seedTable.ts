/**
 * 여러 시드 밸런스 표 — npm run sim:seeds [-- --stages 1,2 --n 20]
 * 시드마다 전투 난수가 달라서, 같은 봇이라도 이기고 지는 비율이 나온다.
 * 열: 스테이지 | CALM 승률·평균 별·평균 남은 생명 | GREEDY 승률·평균 별·평균 남은 생명
 */
import { simulate } from "./simulateBalance";
import type { Difficulty } from "../src/types/game";

const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const stages = (arg("--stages") ?? Array.from({ length: 20 }, (_, i) => i + 1).join(",")).split(",").map(Number);
const N = Number(arg("--n") ?? 20);
const diff = (arg("--difficulty") ?? "NORMAL") as Difficulty;
console.log("stage | CALM win% ★avg lives | GREEDY win% ★avg lives");
for (const S of stages) {
  const row: string[] = [`${Math.floor((S - 1) / 4) + 1}-${((S - 1) % 4) + 1}`];
  for (const policy of ["CALM", "GREEDY"] as const) {
    let w = 0, st = 0, lv = 0;
    for (let k = 0; k < N; k++) {
      const r = simulate(S, policy, diff, 0.05, undefined, 777 + S + k * 1013);
      if (r.victory) { w++; st += r.stars; lv += r.lives; }
    }
    row.push(`${Math.round((100 * w) / N)}% ${w ? (st / w).toFixed(1) : "-"} ${w ? (lv / w).toFixed(1) : "-"}`);
  }
  console.log(row.join(" | "));
}
