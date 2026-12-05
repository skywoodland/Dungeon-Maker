/**
 * 적 이동 검사 — 모든 스테이지를 봇으로 돌리며 한 프레임에 크게 튀는(순간이동) 적과
 * 길 밖으로 벗어난 지상 적을 찾는다.  `npm run verify:motion`
 *
 * - 순간이동: 한 스텝(1/20초) 이동이 JUMP_PX 초과 (의도된 점멸 · 돌진 · 넉백은 분류해서 따로 센다)
 * - 길 이탈: 행군(MARCH) · 포위(SIEGE) 중인 지상 적이 길 중심선에서 길 폭/2 보다 멀다
 */

import { distToPath } from "../src/data/maps";
import { ENEMIES } from "../src/data/balance";
import type { BattleState } from "../src/engine/battle";
import type { EnemyId, Vec2 } from "../src/types/game";
import { simulate, type Policy } from "./simulateBalance";

const JUMP_PX = 24;
const DT = 1 / 20;

type Hit = { stage: string; enemy: string; kind: string; px: number; at: Vec2; t: number };

function check(S: number, policy: Policy, difficulty: "NORMAL" | "HEROIC") {
  const prev = new Map<number, { pos: Vec2; state: string; dist: number }>();
  const jumps: Hit[] = [];
  const offroad: Hit[] = [];
  const label = `${difficulty === "HEROIC" ? "H" : ""}${Math.floor((S - 1) / 4) + 1}-${((S - 1) % 4) + 1}`;
  const onStep = (s: BattleState) => {
    const half = s.map.def.pathWidth / 2;
    const seen = new Set<number>();
    for (const u of s.units) {
      if (u.side !== "ENEMY" || u.dead) continue;
      seen.add(u.uid);
      const p = prev.get(u.uid);
      if (p) {
        const d = Math.hypot(u.pos.x - p.pos.x, u.pos.y - p.pos.y);
        if (d > JUMP_PX) {
          const def = ENEMIES[u.defId as EnemyId];
          // 경로 거리가 같이 크게 뛰었으면 점멸 · 돌진 · 넉백 같은 의도된 이동
          const intended = Math.abs(u.dist - p.dist) > JUMP_PX * 0.8 || !!def?.blink;
          jumps.push({ stage: label, enemy: u.defId, kind: intended ? `의도(${p.state}→${u.state})` : `순간이동(${p.state}→${u.state})`, px: Math.round(d), at: { x: Math.round(u.pos.x), y: Math.round(u.pos.y) }, t: Math.round(s.time) });
        }
      }
      if (!u.flying && (u.state === "MARCH" || u.state === "SIEGE")) {
        const off = distToPath(s.map.edges, u.pos);
        if (off > half) offroad.push({ stage: label, enemy: u.defId, kind: u.state, px: Math.round(off - half), at: { x: Math.round(u.pos.x), y: Math.round(u.pos.y) }, t: Math.round(s.time) });
      }
      prev.set(u.uid, { pos: { ...u.pos }, state: u.state, dist: u.dist });
    }
    for (const k of prev.keys()) if (!seen.has(k)) prev.delete(k);
  };
  simulate(S, policy, difficulty, DT, undefined, 777 + S, onStep);
  return { jumps, offroad };
}

const stages = (process.argv.includes("--stages") ? process.argv[process.argv.indexOf("--stages") + 1] : Array.from({ length: 20 }, (_, i) => i + 1).join(","))
  .split(",")
  .map(Number);
let bad = 0;
for (const S of stages) {
  for (const policy of ["CALM", "GREEDY"] as Policy[]) {
    const { jumps, offroad } = check(S, policy, "NORMAL");
    const tele = jumps.filter((j) => j.kind.startsWith("순간이동"));
    const intended = jumps.length - tele.length;
    bad += tele.length + offroad.length;
    const sample = [...tele.slice(0, 3), ...offroad.slice(0, 3), ...(process.argv.includes("--all") ? jumps.filter((j) => !j.kind.startsWith("순간이동")).slice(0, 4) : [])].map((h) => `${h.enemy} ${h.kind} ${h.px}px @${h.at.x},${h.at.y} t${h.t}`).join(" / ");
    console.log(`${tele[0]?.stage ?? `${Math.floor((S - 1) / 4) + 1}-${((S - 1) % 4) + 1}`} ${policy.padEnd(6)} 순간이동 ${String(tele.length).padStart(4)} · 길 이탈 ${String(offroad.length).padStart(5)} · 의도된 이동 ${intended}${sample ? `  예: ${sample}` : ""}`);
  }
}
console.log(bad ? `✖ 문제 ${bad}건` : "✔ 순간이동 · 길 이탈 없음");
process.exit(bad ? 1 : 0);
