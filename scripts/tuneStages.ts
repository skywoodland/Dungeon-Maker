/**
 * 스테이지 위협도 자동 탐색 (SPEC §12) — npm run sim:tune [-- ST=1,2,3 환경 변수로 일부만]
 * 각 스테이지의 STAGE_TUNE 후보를 격자로 돌려, 조기 호출 0회 봇의 남은 생명이 챕터 목표 띠에 들어오는 가장 높은 값을 고른다.
 * 결과는 출력만 한다 — 손으로 stages.ts 에 옮기고 sim:balance 로 확인.
 */
import { STAGE_TUNE, clearStageCache } from "../src/data/stages";
// 조기 호출 0회 봇 목표 남은 생명 (생명 10 기준, 챕터별) — 1장은 여유, 뒤로 갈수록 빠듯
const BAND: Record<number, [number, number]> = { 1: [7, 9], 2: [6, 8], 3: [5, 8], 4: [5, 7], 5: [4, 7] };
const GRID = [0.45, 0.6, 0.75, 0.9, 1.05, 1.2, 1.35, 1.5, 1.7];
void import("./simulateBalance").then(({ simulate }) => {
  const stages = (process.env.ST ?? "1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20").split(",").map(Number);
  const out: Record<number, number> = {};
  for (const S of stages) {
    const ch = Math.floor((S - 1) / 4) + 1;
    const [lo, hi] = S === 1 ? [8, 10] : BAND[ch];
    const mid = (lo + hi) / 2;
    let best = 1, bestScore = Infinity;
    const row: string[] = [];
    for (const t of GRID) {
      STAGE_TUNE[S] = t;
      clearStageCache();
      const r = simulate(S, "CALM", "NORMAL", 0.05);
      const lives = r.victory ? r.lives : -10;
      // 띠 안이면 0점 + 위협도가 높을수록(적이 많을수록) 가산점, 띠 밖이면 거리
      const score = lives >= lo && lives <= hi ? -t : Math.abs(lives - mid) + 5;
      row.push(`${t}:${r.victory ? r.lives : "L"}`);
      if (score < bestScore) { bestScore = score; best = t; }
    }
    STAGE_TUNE[S] = best;
    clearStageCache();
    const c = simulate(S, "CALM", "NORMAL", 0.05);
    const g = simulate(S, "GREEDY", "NORMAL", 0.05);
    out[S] = best;
    console.log(`S${S} tune ${best} | CALM ${c.victory ? "WIN" : "LOSE"} ${c.lives} ${c.minutes.toFixed(1)}m gold ${c.gold} lord% ${Math.round(c.lordShare * 100)} deaths ${c.lordDeaths} | GREEDY ${g.victory ? "WIN" : "LOSE"} ${g.lives} gold ${g.gold} | ${row.join(" ")}`);
  }
  console.log(JSON.stringify(out));
});
