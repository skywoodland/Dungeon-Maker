/** 웨이브 체크포인트 왕복 시험 — npx tsx scripts/snapTest.ts */
import { simulate } from "./simulateBalance";
import { createBattle, restoreBattle, snapshotBattle, stepBattle, type BattleState } from "../src/engine/battle";

let snap = null as ReturnType<typeof snapshotBattle> | null;
let ref = null as { cfg: BattleState["cfg"]; sum: string } | null;
const sumOf = (s: BattleState) =>
  JSON.stringify({
    u: s.units.filter((u) => u.side === "ALLY" && u.card && !u.dead).map((u) => `${u.card!.id}:${u.tier}`).sort(),
    t: s.traps.filter((t) => t.bodyUid === undefined).map((t) => `${t.card.id}:${t.tier}`).sort(),
    lives: s.lives,
    lord: s.lordTier,
  });
let lastW = 0;
simulate(8, "GREEDY", "NORMAL", 0.05, undefined, 777 + 8, (s) => {
  if (s.waveIdx !== lastW) {
    lastW = s.waveIdx;
    if (s.waveIdx === 4 && !snap) {
      snap = JSON.parse(JSON.stringify(snapshotBattle(s)));
      ref = { cfg: s.cfg, sum: sumOf(s) };
    }
  }
});
if (!snap || !ref) throw new Error("no snapshot");
const b = createBattle({ ...ref.cfg, seed: 5 });
const ok = restoreBattle(b, snap);
const got = sumOf(b);
console.log("restore", ok, "wave", b.waveIdx, "mana", Math.round(b.mana), "time", b.time.toFixed(1));
console.log("same allies/tiers/lives/lord:", got === ref.sum);
if (got !== ref.sum) console.log("\nref", ref.sum, "\ngot", got);
let n = 0;
while (!b.outcome && n++ < 20 * 600) stepBattle(b, 0.05);
console.log("continued:", b.outcome ?? "running", "waveIdx", b.waveIdx, "lives", b.lives);
