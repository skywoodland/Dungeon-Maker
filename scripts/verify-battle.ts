/**
 * 전투 엔진 헤드리스 검증 (SPEC_V3) — 고정 스텝으로 시뮬레이션해 핵심 규칙을 확인한다.
 * - 저지 규칙 · 소환 상한 · 매복 · 함정 · 고유기
 * - 마력 경제: 재생 · 소환 차감 · 지휘 한도 · 회수 60% 환급 · 처치 마력 · 웨이브 조기 호출 보너스
 * - 군주: 탭 이동 · 스킬 재사용 · 쓰러짐 → 부활
 * - 기믹: 마력 샘 · 용암 · 낙석 · 어둠
 * - 전 챕터 대표 스테이지가 승패로 종료된다
 */
import { MAPS } from "../src/data/maps";
import { getStage } from "../src/data/stages";
import { KILL_MANA, MAX_MANA, RECALL_REFUND_RATIO, STAGES_PER_DIFFICULTY, summonCost } from "../src/data/balance";
import {
  FIXED_DT,
  callNextWave,
  canCallWave,
  castSkill,
  commandLord,
  commandUsed,
  createBattle,
  currentWave,
  dealDamage,
  hasLineOfSight,
  lordInWell,
  lordSkill,
  lordUnit,
  recall,
  stepBattle,
  summon,
  summonBlock,
  waveClearRatio,
  type BattleInput,
  type BattleState,
} from "../src/engine/battleEngine";
import { previewPlacement, specOf, type PlaceableRef, type Placement } from "../src/engine/placement";
import type { AllyBossId, Difficulty, MonsterId, StageDef, TrapId, Vec2 } from "../src/types/game";

let failures = 0;
const check = (ok: boolean, msg: string) => {
  if (ok) console.log("  ✓", msg);
  else {
    failures++;
    console.error("  ✗", msg);
  }
};

let uid = 0;
function place(stage: StageDef, items: { ref: PlaceableRef; at: Vec2 }[], existing: Placement[] = []): Placement[] {
  const map = MAPS[stage.mapId];
  const out: Placement[] = [];
  for (const it of items) {
    const pv = previewPlacement(map, specOf(it.ref), it.at, [...existing, ...out]);
    if (!pv.valid) continue;
    out.push({ uid: `v${++uid}`, ref: it.ref, position: pv.position, rotation: pv.rotation, mode: pv.mode, spanEnd: pv.spanEnd });
  }
  return out;
}

const MONSTER_ALL: MonsterId[] = ["mud-golem", "goblin", "skeleton", "spider", "bat", "stone-golem", "hobgoblin", "skeleton-mage", "venom-spider", "vampire-bat", "iron-golem", "troll", "lich", "giant-spider", "gargoyle", "dullahan", "vampire", "balrog"];
const TRAP_ALL: TrapId[] = ["arrow-turret", "flame-turret", "mine", "spike-floor", "poison-gas", "lightning-trap", "fire-tripwire", "crusher-wall"];

const ALL_LV = (lv: number) => {
  const u: Partial<Record<MonsterId, number>> = {};
  for (const id of MONSTER_ALL) u[id] = lv;
  const t: Partial<Record<TrapId, number>> = {};
  for (const id of TRAP_ALL) t[id] = lv;
  return { unitLevels: u, trapLevels: t };
};

/** 검증용: 사전 배치가 시작 마력에 막히지 않도록 넉넉한 경제 */
const rich = (st: StageDef): StageDef => ({ ...st, economy: { ...st.economy, startMana: 9999, commandCap: 999 } });

function battle(stage: StageDef, placements: Placement[], lv: number, extra: Partial<BattleInput> = {}) {
  return createBattle({ map: MAPS[stage.mapId], stage, placements, ...ALL_LV(lv), seed: 1, ...extra });
}

function run(s: BattleState, maxSec = 400, probe?: (s: BattleState) => void) {
  const steps = Math.ceil(maxSec / FIXED_DT);
  for (let i = 0; i < steps && !s.outcome; i++) {
    stepBattle(s, FIXED_DT);
    probe?.(s);
  }
}

function routePoint(stage: StageDef, frac: number, route = 0): Vec2 {
  const routes = Object.values(MAPS[stage.mapId].waypoints);
  const r = routes[route % routes.length];
  return r[Math.floor((r.length - 1) * frac)];
}

const S1 = getStage("NORMAL", 1);

/* ---------- 1. 저지 규칙 ---------- */
console.log("저지 규칙");
{
  const st = rich(S1);
  const s = battle(st, place(st, [{ ref: { kind: "MONSTER", id: "bat" }, at: routePoint(st, 0.35) }]), 1);
  let everBlocked = false;
  run(s, 200, (b) => {
    if (b.units.some((u) => u.side === "ENEMY" && u.blockerId !== null)) everBlocked = true;
  });
  check(!everBlocked, "박쥐(AIR)는 모험가를 한 번도 저지하지 않음");
  check(s.leaks > 0, `모험가가 코어까지 도달 (누수 ${s.leaks})`);
}
{
  const st = rich(S1);
  const s = battle(st, place(st, [{ ref: { kind: "MONSTER", id: "iron-golem" }, at: routePoint(st, 0.4) }]), 10, { seed: 2 });
  let blocked = false;
  run(s, 300, (b) => {
    if (b.units.some((u) => u.side === "ENEMY" && u.blockerId !== null)) blocked = true;
  });
  check(blocked, "아이언 골렘(blocksGround)이 모험가를 저지");
  check(s.outcome === "VICTORY", `Lv.10 아이언 골렘 단독 1-1 승리 (${s.outcome}, 처치 ${s.kills}, 누수 ${s.leaks})`);
}

/* ---------- 2. 리치 소환 상한 · 거미 매복 ---------- */
console.log("고유 행동");
{
  const st = rich(getStage("NORMAL", 10));
  const s = battle(st, place(st, [{ ref: { kind: "MONSTER", id: "lich" }, at: routePoint(st, 0.6) }]), 5, { seed: 3 });
  let maxSk = 0;
  let maxMg = 0;
  run(s, 120, (b) => {
    maxSk = Math.max(maxSk, b.units.filter((u) => u.kind === "SUMMON" && u.defId === "skeleton").length);
    maxMg = Math.max(maxMg, b.units.filter((u) => u.kind === "SUMMON" && u.defId === "skeleton-mage").length);
  });
  check(maxSk === 2 && maxMg === 1, `리치: 동시 스켈레톤 ${maxSk}/2, 메이지 ${maxMg}/1`);
}
{
  const st = rich(S1);
  const at = routePoint(st, 0.3);
  const s = battle(st, place(st, [{ ref: { kind: "MONSTER", id: "spider" }, at: { x: at.x + 60, y: at.y } }]), 3, { seed: 4 });
  const startHidden = s.units[0]?.state === "HIDDEN";
  let leaped = false;
  run(s, 60, (b) => {
    const sp = b.units.find((u) => u.defId === "spider");
    if (sp && (sp.leap || sp.state === "ENGAGE")) leaped = true;
  });
  check(startHidden, "거미: 전투 시작 시 은신 대기");
  check(leaped, "거미: 감지 반경 진입 시 도약 교전");
}

/* ---------- 3. 함정 ---------- */
console.log("함정");
{
  const st = rich(S1);
  const s = battle(
    st,
    place(st, [
      { ref: { kind: "TRAP", id: "arrow-turret" }, at: routePoint(st, 0.2) },
      { ref: { kind: "TRAP", id: "mine" }, at: routePoint(st, 0.5) },
    ]),
    1,
    { seed: 5 },
  );
  check(s.units.some((u) => u.kind === "TURRET") && s.traps.length === 1, "터렛은 HP 개체, 지뢰는 함정 목록");
  let mineGone = -1;
  run(s, 300, (b) => {
    if (mineGone < 0 && !b.traps[0].alive) mineGone = b.time;
  });
  check(mineGone > 0, `지뢰 1회 발동 후 소멸 (t=${mineGone.toFixed(1)}s)`);
}
{
  const st = rich(S1);
  const pl = place(st, [{ ref: { kind: "TRAP", id: "mine" }, at: routePoint(st, 0.3) }]).map((p) => ({ ...p, delay: 2 }));
  const s = battle(st, pl, 1, { seed: 10 });
  let armedAt = -1;
  let firedAt = -1;
  run(s, 120, (b) => {
    const t = b.traps[0];
    if (t && t.armedAt !== null && armedAt < 0) armedAt = t.armedAt;
    if (armedAt >= 0 && firedAt < 0 && (!t || !t.alive)) firedAt = b.time;
  });
  check(armedAt >= 0 && firedAt >= 0 && firedAt - armedAt >= 1.95, `지뢰 2초 지연 (작동 ${armedAt.toFixed(1)}s → 폭발 ${firedAt.toFixed(1)}s)`);
}

/* ---------- 4. 단독 고유기 ---------- */
console.log("단독 고유기");
function solo(id: MonsterId, stageIndex: number, frac: number, maxSec: number, probe: (s: BattleState) => void) {
  const st = rich(getStage("NORMAL", stageIndex));
  const s = battle(st, place(st, [{ ref: { kind: "MONSTER", id }, at: routePoint(st, frac) }]), 10, { seed: 7 });
  run(s, maxSec, probe);
  return s;
}
{
  let ground = false;
  let healed = false;
  solo("vampire", 5, 0.5, 120, (b) => {
    const v = b.units.find((u) => u.defId === "vampire");
    if (!v) return;
    if (!v.air && !v.leap) ground = true;
    if (b.fx.some((f) => f.kind === "TEXT" && f.text.startsWith("+"))) healed = true;
  });
  check(ground, "뱀파이어: 공중 배치 → 지상 급강하");
  check(healed, "뱀파이어: 흡혈/처치 회복 발생");
}
{
  let undying = false;
  solo("dullahan", 36, 0.88, 300, (b) => {
    if (b.units.some((u) => u.defId === "dullahan" && u.undyingUntil > b.time)) undying = true;
  });
  check(undying, "듀라한 Lv.10: 4초 불사 발동");
}
{
  let zone = false;
  solo("balrog", 8, 0.5, 120, (b) => {
    if (b.zones.length) zone = true;
  });
  check(zone, "발록 Lv.10: 착탄 화염 장판");
}

/* ---------- 5. 마력 경제 ---------- */
console.log("마력 경제");
{
  const st = S1;
  const s = battle(st, [], 1, { seed: 20 });
  check(Math.abs(s.mana - st.economy.startMana) < 1e-9, `시작 마력 ${st.economy.startMana}`);
  const m0 = s.mana;
  for (let i = 0; i < 60; i++) stepBattle(s, FIXED_DT);
  check(Math.abs(s.mana - (m0 + st.economy.manaPerSec)) < 0.05, `초당 재생 ${st.economy.manaPerSec} (1초 뒤 ${s.mana.toFixed(2)})`);

  const golem: PlaceableRef = { kind: "MONSTER", id: "mud-golem" };
  const cost = summonCost("MONSTER", "mud-golem");
  const p = place(st, [{ ref: golem, at: routePoint(st, 0.5) }])[0];
  const before = s.mana;
  check(summon(s, p) === null && Math.abs(s.mana - (before - cost.mana)) < 1e-9, `소환 시 마력 ${cost.mana} 차감`);
  check(commandUsed(s) === cost.command, `지휘력 ${commandUsed(s)} 사용`);

  s.mana = 0;
  const p2 = place(st, [{ ref: golem, at: routePoint(st, 0.3) }], [p])[0];
  check(summonBlock(s, golem) === "MANA" && summon(s, p2) === "MANA", "마력 부족 시 소환 불가");

  s.mana = 50;
  const refund = recall(s, p.uid);
  check(refund !== null && Math.abs(refund - cost.mana * RECALL_REFUND_RATIO) < 1e-9 && commandUsed(s) === 0, `회수: 마력 ${refund?.toFixed(1)} 환급 (60%) · 지휘력 반환`);

  s.commandCap = 1;
  check(summon(s, p2) === null && summonBlock(s, golem) === "COMMAND", "지휘 한도 초과 시 소환 불가");

  s.mana = MAX_MANA + 50;
  stepBattle(s, FIXED_DT);
  check(s.mana <= MAX_MANA + 50, "마력 상한 이상으로는 재생하지 않음");
}
{
  // 처치 마력
  const st = rich(S1);
  const s = battle(st, place(st, [{ ref: { kind: "MONSTER", id: "iron-golem" }, at: routePoint(st, 0.4) }]), 10, { seed: 21 });
  s.manaRegen = 0;
  s.mana = 0;
  const m0 = s.mana;
  let killsAtGain = 0;
  run(s, 60, (b) => {
    if (!killsAtGain && b.kills > 0) killsAtGain = b.kills;
  });
  check(s.kills > 0 && s.mana - m0 >= KILL_MANA.BASIC * s.kills * st.economy.factor - 1e-6, `처치 ${s.kills} → 마력 +${(s.mana - m0).toFixed(1)}`);
}
{
  // 웨이브 조기 호출
  const st = rich(S1);
  const s = battle(st, place(st, [{ ref: { kind: "MONSTER", id: "iron-golem" }, at: routePoint(st, 0.4) }]), 10, { seed: 22 });
  check(!canCallWave(s), "웨이브 1 출현 중에는 조기 호출 불가");
  let t = 0;
  while (!canCallWave(s) && t < 120) {
    stepBattle(s, FIXED_DT);
    t += FIXED_DT;
  }
  s.mana = 0;
  const m0 = s.mana;
  const w0 = s.activeWave;
  const bonus = callNextWave(s);
  check(bonus !== null && bonus > 0 && s.activeWave === w0 + 1 && s.mana > m0, `모두 출현 후 [다음 웨이브] → 웨이브 ${s.activeWave + 1} · 보너스 마력 +${bonus?.toFixed(1)}`);
  check(s.stats.earlyCalls === 1, "조기 호출 횟수 집계");
}
{
  // 사전 배치는 시작 마력에서 차감, 모자라면 버린다
  const st = S1;
  const items = Array.from({ length: 8 }, (_, i) => ({ ref: { kind: "MONSTER", id: "goblin" } as PlaceableRef, at: routePoint(st, 0.2 + i * 0.08) }));
  const pl = place(st, items);
  const s = battle(st, pl, 1, { seed: 23 });
  const n = s.units.filter((u) => u.placementUid).length;
  const c = summonCost("MONSTER", "goblin").mana;
  check(n === Math.min(pl.length, Math.floor(st.economy.startMana / c)) && s.mana >= 0, `사전 배치 ${pl.length}기 중 시작 마력 안의 ${n}기만 출전 (남은 마력 ${s.mana.toFixed(0)})`);
}

/* ---------- 6. 군주 ---------- */
console.log("군주");
function lordBattle(id: AllyBossId, stageIndex: number, level = 1) {
  const st = rich(getStage("NORMAL", stageIndex));
  return battle(st, [], 1, { seed: 30, lord: { id, level } });
}
{
  const s = lordBattle("fenrir", 1);
  const u = lordUnit(s);
  check(!!u && u.kind === "BOSS", "펜리르 군주 등장 (코어 앞)");
  const roar = lordSkill(s, "roar")!;
  check(Math.abs(roar.remaining - roar.cooldown / 2) < 1e-6 && castSkill(s, "roar", u!.pos) === "NOT_READY", "전투 시작 시 재사용 대기 절반부터");
  const goal = routePoint(s.stage, 0.4);
  check(commandLord(s, goal), "탭 → 이동 명령");
  let d = 999;
  run(s, 12, (b) => {
    const lu = lordUnit(b);
    if (lu) d = Math.min(d, Math.hypot(lu.pos.x - b.lord!.rally.x, lu.pos.y - b.lord!.rally.y));
  });
  const u2 = lordUnit(s);
  check(d < 20, `군주가 벽을 돌아 집결 지점에 도착 (최소 거리 ${d.toFixed(0)})`);
  roar.remaining = 0;
  check(castSkill(s, "roar", u2!.pos) === null && roar.remaining > 0, "사냥의 포효 시전 → 재사용 대기");
  check(s.stats.skillCasts === 1, "스킬 사용 횟수 집계");
  roar.remaining = 0;
  check(castSkill(s, "roar", u2!.pos) === null, "재사용 대기가 끝나면 다시 사용 가능 (전투당 횟수 제한 없음)");

  dealDamage(s, null, u2!, 1e9, "TRUE");
  stepBattle(s, FIXED_DT);
  check(!lordUnit(s) && s.lord!.respawnAt !== null && s.stats.lordDeaths === 1, "군주 쓰러짐 → 부활 대기");
  roar.remaining = 0;
  check(castSkill(s, "roar", { x: 0, y: 0 }) === "LORD_DOWN", "쓰러진 동안 스킬 불가");
  const wait = s.lord!.respawnAt! - s.time;
  run(s, wait + 0.5);
  check(!!lordUnit(s), `${wait.toFixed(0)}초 뒤 코어 앞에서 부활`);
}
{
  let bleed = false;
  let leapt = false;
  const st = rich(getStage("NORMAL", 3));
  const s = battle(st, [], 1, { seed: 31, lord: { id: "fenrir", level: 10 } });
  commandLord(s, routePoint(st, 0.5));
  run(s, 120, (b) => {
    if (b.units.some((u) => u.side === "ENEMY" && u.statuses.some((x) => x.id === "BLEED" && x.stacks >= 2))) bleed = true;
    if (b.units.some((u) => u.defId === "fenrir" && u.leap)) leapt = true;
  });
  check(leapt && bleed, `펜리르: 고속 도약(${leapt}) + 중첩 출혈(${bleed})`);
}
{
  const s = lordBattle("fenrir", 1, 10);
  const s1 = lordBattle("fenrir", 1, 1);
  check(lordSkill(s, "roar")!.cooldown < lordSkill(s1, "roar")!.cooldown, "군주 Lv.10: 재사용 대기 감소");
}

/* ---------- 7. 기믹 ---------- */
console.log("기믹");
function stageWith(g: StageDef["gimmick"]): StageDef {
  for (let i = 1; i <= STAGES_PER_DIFFICULTY; i++) {
    const st = getStage("NORMAL", i);
    if (st.gimmick === g) return st;
  }
  throw new Error(`no stage with ${g}`);
}
{
  const st = stageWith("MANA_WELL");
  const s = battle(rich(st), [], 1, { seed: 40, lord: { id: "fenrir", level: 1 } });
  const well = s.gimmick!.well!;
  commandLord(s, well.pos);
  let t = 0;
  while (!lordInWell(s) && t < 30) {
    stepBattle(s, FIXED_DT);
    t += FIXED_DT;
  }
  s.mana = 0;
  const m0 = s.mana;
  for (let i = 0; i < 60; i++) stepBattle(s, FIXED_DT);
  check(s.mana - m0 > st.economy.manaPerSec * 1.5, `${st.label} 마력 샘: 군주가 샘에 서면 재생 증가 (+${(s.mana - m0).toFixed(2)}/s)`);
}
for (const g of ["LAVA", "ROCKFALL"] as const) {
  const st = stageWith(g);
  const s = battle(rich(st), [], 1, { seed: 41 });
  s.coreHp = s.coreMaxHp = 999;
  let strikes = 0;
  run(s, 90, (b) => {
    strikes = Math.max(strikes, b.gimmick?.strikes.length ?? 0);
  });
  check(strikes > 0, `${st.label} ${g === "LAVA" ? "용암 분출" : "낙석"} 예고 발생`);
}
{
  const st = stageWith("DARK");
  const s = battle(rich(st), place(rich(st), [{ ref: { kind: "TRAP", id: "arrow-turret" }, at: routePoint(st, 0.3) }]), 1, { seed: 42 });
  const s2 = battle(rich(S1), place(rich(S1), [{ ref: { kind: "TRAP", id: "arrow-turret" }, at: routePoint(S1, 0.3) }]), 1, { seed: 42 });
  const a = s.units.find((u) => u.kind === "TURRET")?.radii.attack ?? 0;
  const b = s2.units.find((u) => u.kind === "TURRET")?.radii.attack ?? 0;
  check(a > 0 && a < b, `${st.label} 어둠: 원거리 사거리 감소 (${b} → ${a.toFixed(0)})`);
}

/* ---------- 8. 벽 시야 · 웨이브 특성 ---------- */
console.log("벽 시야 · 특성");
{
  const s = battle(S1, [], 1);
  const w = s.map.wallSegments[0];
  const mid = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 };
  const dx = w.b.x - w.a.x;
  const dy = w.b.y - w.a.y;
  const len = Math.hypot(dx, dy);
  const n = { x: -dy / len, y: dx / len };
  check(!hasLineOfSight(s, { x: mid.x + n.x * 30, y: mid.y + n.y * 30 }, { x: mid.x - n.x * 30, y: mid.y - n.y * 30 }), "벽을 가로지르는 사선은 차단");
  const route = Object.values(s.map.waypoints)[0];
  check(hasLineOfSight(s, route[0], { x: (route[0].x + route[1].x) / 2, y: (route[0].y + route[1].y) / 2 }), "같은 통로 안 사선은 통과");
}
{
  let st: StageDef | null = null;
  for (let i = 1; i <= STAGES_PER_DIFFICULTY && !st; i++) if (getStage("NORMAL", i).waves.some((w) => w.trait)) st = getStage("NORMAL", i);
  check(!!st, `웨이브 특성 스테이지 존재 (${st?.label})`);
  if (st) {
    const s = battle(st, [], 1, { seed: 11 });
    s.coreHp = s.coreMaxHp = 999;
    let traited = false;
    run(s, 600, (b) => {
      if (b.units.some((u) => u.trait)) traited = true;
      if (canCallWave(b)) callNextWave(b);
    });
    check(traited, `${st.label} 특성 웨이브 모험가에게 특성 부여`);
  }
}

/* ---------- 9. 스테이지 진행 ---------- */
console.log("스테이지 진행");
const LORD_OF: Record<number, AllyBossId> = { 1: "fenrir", 2: "chimera", 3: "arcane-colossus", 4: "corrupted-worldtree", 5: "dragon" };
for (const [idx, diff] of [
  [1, "NORMAL"],
  [8, "NORMAL"],
  [16, "NORMAL"],
  [24, "NORMAL"],
  [32, "NORMAL"],
  [40, "NORMAL"],
  [40, "ADVANCED"],
] as [number, Difficulty][]) {
  const stage = getStage(diff, idx);
  const st = rich(stage);
  const map = MAPS[stage.mapId];
  const routes = Object.values(map.waypoints);
  const pick = (r: number, f: number) => routes[r % routes.length][Math.floor((routes[r % routes.length].length - 1) * f)];
  const items: { ref: PlaceableRef; at: Vec2 }[] = [];
  const roster: MonsterId[] = ["iron-golem", "troll", "dullahan", "lich", "balrog", "vampire", "gargoyle", "giant-spider", "stone-golem", "hobgoblin", "skeleton", "goblin"];
  roster.forEach((id, i) => items.push({ ref: { kind: "MONSTER", id }, at: pick(i, 0.25 + (i % 6) * 0.1) }));
  TRAP_ALL.forEach((id, i) => items.push({ ref: { kind: "TRAP", id }, at: pick(i, 0.15 + i * 0.08) }));
  const pl = place(st, items);
  const lord = LORD_OF[Math.ceil(idx / 8)];
  const s = battle(st, pl, diff === "ADVANCED" ? 10 : Math.min(10, 1 + Math.floor(idx / 5)), { seed: idx, lord: { id: lord, level: 10 } });
  commandLord(s, pick(0, 0.8));
  const t0 = performance.now();
  const seen = new Set<string>();
  run(s, 1200, (b) => {
    for (const u of b.units) {
      for (const x of u.statuses) seen.add(x.id);
      if (u.kind === "SUMMON") seen.add("SUMMON");
    }
    for (const f of b.fx) seen.add(`FX_${f.kind}`);
    if (b.lord) for (const k of b.lord.skills) if (k.remaining <= 0 && lordUnit(b)) castSkill(b, k.id, lordUnit(b)!.pos);
  });
  const ms = performance.now() - t0;
  const expect: Record<AllyBossId, string[]> = {
    fenrir: ["BLEED"],
    chimera: ["POISON", "BURN"],
    "arcane-colossus": ["FX_BEAM"],
    "corrupted-worldtree": ["ROOT"],
    dragon: ["BURN"],
  };
  // 1-1 은 몬스터가 먼저 다 처리해 군주 교전이 없을 수 있다 (펜리르 고유기는 위에서 따로 검증)
  const need = [...(idx === 1 ? [] : expect[lord]), "SUMMON"];
  const missing = need.filter((k) => !seen.has(k));
  check(missing.length === 0, `${stage.label} 군주(${lord}) 고유기: ${need.join(", ")}${missing.length ? ` — 누락 ${missing.join(", ")}` : ""}`);
  check(
    s.outcome !== null,
    `${stage.label}: ${s.outcome} — ${s.time.toFixed(0)}s, 웨이브 ${currentWave(s)}/${s.totalWaves}, 처치 ${s.kills}, 누수 ${s.leaks}, 코어 ${s.coreHp}/${s.coreMaxHp}, 진행률 ${(waveClearRatio(s) * 100).toFixed(0)}%, 배치 ${pl.length}기, 스킬 ${s.stats.skillCasts}회, 시뮬 ${ms.toFixed(0)}ms`,
  );
}

console.log(failures ? `\n${failures} failure(s)` : "\nall checks passed");
process.exit(failures ? 1 : 0);
