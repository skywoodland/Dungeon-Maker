/**
 * 전투 엔진 헤드리스 검증 — 고정 스텝으로 시뮬레이션해 핵심 규칙을 확인한다.
 * - 공중 유닛은 지상 모험가를 저지하지 못한다
 * - 지상 근접(blocksGround) 유닛은 저지한다
 * - 리치 소환 상한 / 매복 은신 / 터렛 파괴 / 함정 1회 발동
 * - 스테이지 1·10·25·50 전체 전투가 승패로 종료된다
 */
import { MAPS } from "../src/data/maps";
import { getStage } from "../src/data/stages";
import { FIXED_DT, castSkill, skillReadyIn, createBattle, addPlacements, currentWave, removePlacement, startNextWave, hasLineOfSight, stepBattle, waveClearRatio, type BattleState } from "../src/engine/battleEngine";
import { previewPlacement, specOf, type PlaceableRef, type Placement } from "../src/engine/placement";
import type { Difficulty, MonsterId, TrapId, Vec2 } from "../src/types/game";

let failures = 0;
const check = (ok: boolean, msg: string) => {
  if (ok) console.log("  ✓", msg);
  else {
    failures++;
    console.error("  ✗", msg);
  }
};

let uid = 0;
function place(stageIndex: number, difficulty: Difficulty, items: { ref: PlaceableRef; at: Vec2 }[]): Placement[] {
  const stage = getStage(difficulty, stageIndex);
  const map = MAPS[stage.mapId];
  const out: Placement[] = [];
  for (const it of items) {
    const pv = previewPlacement(map, specOf(it.ref), it.at, out);
    if (!pv.valid) continue;
    out.push({ uid: `v${++uid}`, ref: it.ref, position: pv.position, rotation: pv.rotation, mode: pv.mode, spanEnd: pv.spanEnd });
  }
  return out;
}

const ALL_LV = (lv: number) => {
  const u: Partial<Record<MonsterId, number>> = {};
  for (const id of ["mud-golem", "goblin", "skeleton", "spider", "bat", "stone-golem", "hobgoblin", "skeleton-mage", "venom-spider", "vampire-bat", "iron-golem", "troll", "lich", "giant-spider", "gargoyle", "dullahan", "vampire", "balrog"] as MonsterId[]) u[id] = lv;
  const t: Partial<Record<TrapId, number>> = {};
  for (const id of ["arrow-turret", "flame-turret", "mine", "spike-floor", "poison-gas", "lightning-trap", "fire-tripwire", "crusher-wall"] as TrapId[]) t[id] = lv;
  return { unitLevels: u, trapLevels: t };
};

function run(s: BattleState, maxSec = 400, probe?: (s: BattleState) => void) {
  const steps = Math.ceil(maxSec / FIXED_DT);
  for (let i = 0; i < steps && !s.outcome; i++) {
    stepBattle(s, FIXED_DT);
    // 정비 단계는 추가 배치 없이 바로 다음 웨이브
    if (s.phase === "INTERMISSION") startNextWave(s);
    probe?.(s);
  }
}

function routePoint(stageIndex: number, frac: number): Vec2 {
  const stage = getStage("NORMAL", stageIndex);
  const route = Object.values(MAPS[stage.mapId].waypoints)[0];
  return route[Math.floor((route.length - 1) * frac)];
}

/* ---------- 1. 공중 유닛은 저지 불가 ---------- */
console.log("공중 저지 규칙");
{
  const at = routePoint(1, 0.35);
  const pl = place(1, "NORMAL", [{ ref: { kind: "MONSTER", id: "bat" }, at }]);
  const s = createBattle({ map: MAPS[getStage("NORMAL", 1).mapId], stage: getStage("NORMAL", 1), placements: pl, ...ALL_LV(1), awakenedUnits: [], seed: 1 });
  let everBlocked = false;
  run(s, 200, (st) => {
    if (st.units.some((u) => u.side === "ENEMY" && u.blockerId !== null)) everBlocked = true;
  });
  check(!everBlocked, "박쥐(AIR)는 모험가를 한 번도 저지하지 않음");
  check(s.leaks > 0, `모험가가 코어까지 도달 (누수 ${s.leaks})`);
}

/* ---------- 2. 지상 근접은 저지 ---------- */
console.log("지상 저지 규칙");
{
  const at = routePoint(1, 0.4);
  const pl = place(1, "NORMAL", [{ ref: { kind: "MONSTER", id: "iron-golem" }, at }]);
  const s = createBattle({ map: MAPS[getStage("NORMAL", 1).mapId], stage: getStage("NORMAL", 1), placements: pl, ...ALL_LV(10), awakenedUnits: [], seed: 2 });
  let blocked = false;
  run(s, 200, (st) => {
    if (st.units.some((u) => u.side === "ENEMY" && u.blockerId !== null)) blocked = true;
  });
  check(blocked, "아이언 골렘(blocksGround)이 모험가를 저지");
  check(s.outcome === "VICTORY", `Lv.10 아이언 골렘 단독 1-1 승리 (${s.outcome}, 처치 ${s.kills}, 누수 ${s.leaks})`);
}

/* ---------- 3. 리치 소환 상한 ---------- */
console.log("리치 소환");
{
  const at = routePoint(10, 0.6);
  const pl = place(10, "NORMAL", [{ ref: { kind: "MONSTER", id: "lich" }, at }]);
  const s = createBattle({ map: MAPS[getStage("NORMAL", 10).mapId], stage: getStage("NORMAL", 10), placements: pl, ...ALL_LV(5), awakenedUnits: [], seed: 3 });
  let maxSk = 0;
  let maxMg = 0;
  run(s, 120, (st) => {
    maxSk = Math.max(maxSk, st.units.filter((u) => u.kind === "SUMMON" && u.defId === "skeleton").length);
    maxMg = Math.max(maxMg, st.units.filter((u) => u.kind === "SUMMON" && u.defId === "skeleton-mage").length);
  });
  check(maxSk === 2 && maxMg === 1, `동시 스켈레톤 ${maxSk}/2, 메이지 ${maxMg}/1`);
}

/* ---------- 4. 거미 매복 ---------- */
console.log("거미 매복");
{
  const at = routePoint(1, 0.3);
  const pl = place(1, "NORMAL", [{ ref: { kind: "MONSTER", id: "spider" }, at: { x: at.x + 60, y: at.y } }]);
  const s = createBattle({ map: MAPS[getStage("NORMAL", 1).mapId], stage: getStage("NORMAL", 1), placements: pl, ...ALL_LV(3), awakenedUnits: [], seed: 4 });
  const startHidden = s.units[0]?.state === "HIDDEN";
  let leaped = false;
  run(s, 60, (st) => {
    const sp = st.units.find((u) => u.defId === "spider");
    if (sp && (sp.leap || sp.state === "ENGAGE")) leaped = true;
  });
  check(startHidden, "전투 시작 시 은신 대기");
  check(leaped, "감지 반경 진입 시 도약 교전");
}

/* ---------- 5. 터렛 파괴 / 함정 소멸 ---------- */
console.log("함정");
{
  const at = routePoint(1, 0.2);
  const at2 = routePoint(1, 0.5);
  const pl = place(1, "NORMAL", [
    { ref: { kind: "TRAP", id: "arrow-turret" }, at },
    { ref: { kind: "TRAP", id: "mine" }, at: at2 },
  ]);
  const s = createBattle({ map: MAPS[getStage("NORMAL", 1).mapId], stage: getStage("NORMAL", 1), placements: pl, ...ALL_LV(1), awakenedUnits: [], seed: 5 });
  check(s.units.some((u) => u.kind === "TURRET") && s.traps.length === 1, "터렛은 HP 개체, 지뢰는 함정 목록");
  let mineGone = -1;
  run(s, 300, (st) => {
    if (mineGone < 0 && !st.traps[0].alive) mineGone = st.time;
  });
  check(mineGone > 0, `지뢰 1회 발동 후 소멸 (t=${mineGone.toFixed(1)}s)`);
  check(!s.units.some((u) => u.kind === "TURRET") || s.outcome === "VICTORY", `터렛 HP 0 시 파괴 또는 생존 승리 (${s.outcome})`);
}

/* ---------- 6. 단독 고유기 ---------- */
console.log("단독 고유기");
function solo(id: MonsterId | "fenrir", stageIndex: number, frac: number, maxSec: number, probe: (s: BattleState) => void) {
  const ref: PlaceableRef = id === "fenrir" ? { kind: "BOSS", id } : { kind: "MONSTER", id };
  const pl = place(stageIndex, "NORMAL", [{ ref, at: routePoint(stageIndex, frac) }]);
  const stage = getStage("NORMAL", stageIndex);
  const s = createBattle({ map: MAPS[stage.mapId], stage, placements: pl, ...ALL_LV(10), awakenedUnits: ["dullahan", "vampire", "balrog"], seed: 7 });
  run(s, maxSec, probe);
  return s;
}
{
  let ground = false;
  let firstTarget: string | null = null;
  let healed = false;
  solo("vampire", 5, 0.5, 120, (st) => {
    const v = st.units.find((u) => u.defId === "vampire");
    if (!v) return;
    if (!v.air && !v.leap) ground = true;
    if (firstTarget === null && v.targetId !== null) firstTarget = String(st.units.find((u) => u.id === v.targetId)?.defId ?? "");
    if (st.fx.some((f) => f.kind === "TEXT" && f.text.startsWith("+"))) healed = true;
  });
  check(ground, "뱀파이어: 공중 배치 → 지상 급강하");
  check(firstTarget === "archer" || firstTarget === "mage" || firstTarget === "healer", `뱀파이어: 후방 우선 타격 (첫 대상 ${firstTarget})`);
  check(healed, "뱀파이어: 흡혈/처치 회복 발생");
}
{
  let bleed = false;
  let leapt = false;
  solo("fenrir", 10, 0.5, 120, (st) => {
    if (st.units.some((u) => u.side === "ENEMY" && u.statuses.some((x) => x.id === "BLEED" && x.stacks >= 2))) bleed = true;
    if (st.units.some((u) => u.defId === "fenrir" && u.leap)) leapt = true;
  });
  check(leapt && bleed, `펜리르: 고속 도약(${leapt}) + 중첩 출혈(${bleed})`);
}
{
  let undying = false;
  solo("dullahan", 45, 0.88, 300, (st) => {
    if (st.units.some((u) => u.defId === "dullahan" && u.undyingUntil > st.time)) undying = true;
  });
  check(undying, "듀라한 Lv.10: 4초 불사 발동");
}
{
  let zone = false;
  solo("balrog", 8, 0.5, 120, (st) => {
    if (st.zones.length) zone = true;
  });
  check(zone, "발록 Lv.10: 착탄 화염 장판");
}

/* ---------- 7. 웨이브 정비 단계 ---------- */
console.log("웨이브 정비");
{
  const stage = getStage("NORMAL", 1);
  const pl = place(1, "NORMAL", [{ ref: { kind: "MONSTER", id: "iron-golem" }, at: routePoint(1, 0.4) }]);
  const s = createBattle({ map: MAPS[stage.mapId], stage, placements: pl, ...ALL_LV(10), awakenedUnits: [], seed: 9 });
  let t = 0;
  while (s.phase === "WAVE" && !s.outcome && t < 200) {
    stepBattle(s, FIXED_DT);
    t += FIXED_DT;
  }
  check(s.phase === "INTERMISSION" && s.activeWave === 0, `웨이브 1 클리어 후 정비 진입 (t=${t.toFixed(1)}s)`);
  const waitFrom = s.time;
  for (let i = 0; i < 600; i++) stepBattle(s, FIXED_DT);
  check(s.phase === "INTERMISSION" && s.spawnQueue.length === 0 && !s.units.some((u) => u.side === "ENEMY"), `정비 중 ${(s.time - waitFrom).toFixed(0)}초 대기해도 다음 웨이브 미출현`);
  const extra = place(1, "NORMAL", [{ ref: { kind: "TRAP", id: "arrow-turret" }, at: routePoint(1, 0.6) }]);
  check(addPlacements(s, extra) && s.units.some((u) => u.kind === "TURRET" && u.placementUid === extra[0].uid), "정비 중 추가 배치 → 즉시 전투 개체 생성");
  check(removePlacement(s, extra[0].uid) && !s.units.some((u) => u.placementUid === extra[0].uid), "정비 중 추가 배치 되돌리기");
  check(startNextWave(s) && s.phase === "WAVE" && s.activeWave === 1 && s.spawnQueue.length > 0, "[웨이브 시작] → 웨이브 2 출현 예약");
  check(!addPlacements(s, extra), "웨이브 진행 중에는 추가 배치 불가");
}

/* ---------- 7b. 벽 시야 차단 ---------- */
console.log("벽 시야");
{
  const stage = getStage("NORMAL", 1);
  const s = createBattle({ map: MAPS[stage.mapId], stage, placements: [], ...ALL_LV(1), awakenedUnits: [], seed: 1 });
  // 벽 하나를 골라 그 양쪽(법선 ±) 두 점 사이 시야가 막히는지 확인
  const w = s.map.wallSegments[0];
  const mid = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 };
  const dx = w.b.x - w.a.x, dy = w.b.y - w.a.y, len = Math.hypot(dx, dy);
  const n = { x: -dy / len, y: dx / len };
  const p1 = { x: mid.x + n.x * 30, y: mid.y + n.y * 30 };
  const p2 = { x: mid.x - n.x * 30, y: mid.y - n.y * 30 };
  check(!hasLineOfSight(s, p1, p2), "벽을 가로지르는 사선은 차단");
  const route = Object.values(s.map.waypoints)[0];
  check(hasLineOfSight(s, route[0], { x: (route[0].x + route[1].x) / 2, y: (route[0].y + route[1].y) / 2 }), "같은 통로 안 사선은 통과");
}

/* ---------- 8. 스테이지 전체 진행 ---------- */
/* ---------- 스킬 · 매복 지연 · 웨이브 특성 · 치명타 ---------- */
console.log("스킬 · 지연 · 특성");
{
  const st = getStage("NORMAL", 1);
  const s = createBattle({ map: MAPS[st.mapId], stage: st, placements: [], ...ALL_LV(1), awakenedUnits: [], seed: 9, autoStartWaves: true, skills: ["meteor"] });
  check(castSkill(s, "meteor", { x: 0, y: 0 }) !== null, "준비 전 / 대상 없음 → 시전 실패");
  let cast = false;
  run(s, 120, (b) => {
    if (cast || skillReadyIn(b, "meteor") > 0) return;
    const e = b.units.find((u) => u.side === "ENEMY" && u.alive && !u.isHero && !u.isBoss);
    if (e && castSkill(b, "meteor", e.pos) === null) cast = true;
  });
  check(cast && s.skills[0].used && s.skillsUsed === 1, "메테오 준비 20초 후 1회 시전");
  check(castSkill(s, "meteor", { x: 0, y: 0 }) === "USED", "전투당 1회");
}
{
  // 지뢰 2초 지연: 밟힌 뒤 바로 터지지 않는다
  const st = getStage("NORMAL", 1);
  const at = routePoint(1, 0.3);
  const pl = place(1, "NORMAL", [{ ref: { kind: "TRAP", id: "mine" }, at }]).map((p) => ({ ...p, delay: 2 }));
  const s = createBattle({ map: MAPS[st.mapId], stage: st, placements: pl, ...ALL_LV(1), awakenedUnits: [], seed: 10, autoStartWaves: true });
  let armedAt = -1;
  let firedAt = -1;
  run(s, 120, (b) => {
    const t = b.traps[0];
    if (t && t.armedAt !== null && armedAt < 0) armedAt = t.armedAt;
    if (armedAt >= 0 && firedAt < 0 && (!t || !t.alive)) firedAt = b.time;
  });
  check(armedAt >= 0 && firedAt >= 0 && firedAt - armedAt >= 1.95, `지뢰 2초 지연 (작동 ${armedAt.toFixed(1)}s → 폭발 ${firedAt.toFixed(1)}s)`);
}
{
  const st = getStage("NORMAL", 4);
  const w = st.waves.findIndex((x) => x.trait);
  check(w === 4 && st.waves[w].trait?.kind === "TRAP_SIGHT", "1-4 W5 마법사 함정 감지 특성");
  const s = createBattle({ map: MAPS[st.mapId], stage: st, placements: [], ...ALL_LV(1), awakenedUnits: [], seed: 11, autoStartWaves: true });
  s.coreHp = s.coreMaxHp = 999; // 특성 웨이브까지 버티도록
  let traited = false;
  run(s, 400, (b) => {
    if (b.units.some((u) => u.trait?.kind === "TRAP_SIGHT")) traited = true;
  });
  check(traited, "특성 웨이브 마법사에게 특성 부여");
}

console.log("스테이지 진행");
for (const [idx, diff] of [
  [1, "NORMAL"],
  [10, "NORMAL"],
  [25, "NORMAL"],
  [30, "NORMAL"],
  [40, "NORMAL"],
  [50, "NORMAL"],
  [50, "ADVANCED"],
] as [number, Difficulty][]) {
  const stage = getStage(diff, idx);
  const map = MAPS[stage.mapId];
  const routes = Object.values(map.waypoints);
  const items: { ref: PlaceableRef; at: Vec2 }[] = [];
  const pick = (r: number, f: number) => routes[r % routes.length][Math.floor((routes[r % routes.length].length - 1) * f)];
  if (stage.allyBossId) items.push({ ref: { kind: "BOSS", id: stage.allyBossId }, at: pick(0, 0.88) }); // 다중 경로 맵은 합류 지점 근처
  const roster: MonsterId[] = ["iron-golem", "troll", "dullahan", "lich", "balrog", "vampire", "gargoyle", "giant-spider", "stone-golem", "hobgoblin", "skeleton", "goblin"];
  roster.forEach((id, i) => items.push({ ref: { kind: "MONSTER", id }, at: pick(i, 0.25 + (i % 6) * 0.1) }));
  (["arrow-turret", "flame-turret", "mine", "spike-floor", "poison-gas", "lightning-trap", "fire-tripwire", "crusher-wall"] as TrapId[]).forEach((id, i) =>
    items.push({ ref: { kind: "TRAP", id }, at: pick(i, 0.15 + i * 0.08) }),
  );
  const pl = place(idx, diff, items);
  const s = createBattle({ map, stage, placements: pl, ...ALL_LV(diff === "ADVANCED" ? 10 : Math.min(10, 1 + Math.floor(idx / 6))), awakenedUnits: ["dullahan", "vampire", "balrog"], seed: idx });
  const t0 = performance.now();
  const seen = new Set<string>();
  run(s, 900, (st) => {
    for (const u of st.units) {
      for (const x of u.statuses) seen.add(x.id);
      if (u.defId === "vampire" && !u.air && !u.leap) seen.add("VAMPIRE_GROUND");
      if (u.kind === "SUMMON") seen.add("SUMMON");
      if (u.undyingUntil > 0) seen.add("UNDYING");
    }
    for (const f of st.fx) seen.add(`FX_${f.kind}`);
    if (st.zones.length) seen.add("ZONE");
  });
  const ms = performance.now() - t0;
  const expect: Record<string, string[]> = {
    "fenrir": [],
    "chimera": ["POISON", "BURN"],
    "arcane-colossus": ["FX_BEAM"],
    "corrupted-worldtree": ["ROOT", "POISON"],
    "dragon": ["FEAR", "BURN"],
  };
  const need = [...(stage.allyBossId ? expect[stage.allyBossId] : []), "SUMMON"];
  const missing = need.filter((k) => !seen.has(k));
  check(missing.length === 0, `${stage.label} 고유기 발동: ${need.join(", ")}${missing.length ? ` — 누락 ${missing.join(", ")}` : ""}`);
  check(
    s.outcome !== null,
    `${stage.label} ${diff === "ADVANCED" ? "고급" : "일반"}: ${s.outcome} — ${s.time.toFixed(0)}s, 웨이브 ${currentWave(s)}/${s.totalWaves}, 처치 ${s.kills}, 누수 ${s.leaks}, 코어 ${s.coreHp}/${s.coreMaxHp}, 진행률 ${(waveClearRatio(s) * 100).toFixed(0)}%, 배치 ${pl.length}기, 시뮬 ${ms.toFixed(0)}ms`,
  );
}

console.log(failures ? `\n${failures} failure(s)` : "\nall checks passed");
process.exit(failures ? 1 : 0);
