/**
 * 밸런스 시뮬레이터 (SPEC §12) — npm run sim:balance [-- --stages 1,2,3 --dt 0.05]
 *
 * 정해진 진형 규칙으로 배치·강화하는 봇이 두 정책으로 각 스테이지를 끝까지 돌린다.
 * - CALM: 조기 호출 0회 (첫 웨이브도 준비 시간이 끝날 때까지 기다림)
 * - GREEDY: 부를 수 있게 되면 바로 조기 호출
 * 결과: 승패 · 남은 생명 · 판 길이(1x 분) · 골드 · 처치 · 보조 코어 손실
 */

import { LORDS, MONSTERS, MONSTER_IDS, TRAPS, TRAP_IDS, waveCountFor } from "../src/data/balance";
import { nearestPathPoint } from "../src/data/maps";
import { computeReward } from "../src/data/rewards";
import { getStage } from "../src/data/stages";
import { TALENTS, talentCost } from "../src/data/talents";
import {
  callNextWave,
  canCallWave,
  castBlock,
  castSkill,
  commandLord,
  createBattle,
  drainEvents,
  lordUnit,
  lordUpgradeCost,
  pickBoon,
  placeBlock,
  placeCard,
  rebuildBlock,
  rebuildSubCore,
  resolvePlacement,
  routePoint,
  stepBattle,
  upgrade,
  upgradeBlock,
  upgradeCost,
  upgradeLord,
  wavesCleared,
  type BattleState,
} from "../src/engine/battle";
import { airShare, cardFit, cardHitsAir, cardScore, stageThreatWeights } from "../src/data/affinity";
import type { Branch, CardRef, Deck, Difficulty, LordId, MonsterId, TalentRanks, TrapId, Vec2 } from "../src/types/game";

export type Policy = "CALM" | "GREEDY";

/* ---------------------------- 진행도 가정 ---------------------------- */

/**
 * S 스테이지에 도착한 보통 플레이어의 특성 랭크 (v6: 별로 찍는다).
 * 앞 스테이지를 평균 별 2.6개로 깼다고 보고, 4갈래를 돌아가며 위 노드부터 한 랭크씩 산다.
 */
export const STARS_PER_STAGE = 2.6;
function typicalTalents(S: number, difficulty: Difficulty = "NORMAL"): TalentRanks {
  const ranks: TalentRanks = {};
  // 영웅은 일반 20판을 다 깬 뒤 + 앞 영웅 스테이지 별
  let budget = Math.floor(STARS_PER_STAGE * (S - 1) + (difficulty === "HEROIC" ? STARS_PER_STAGE * 20 : 0));
  const branches = ["LEGION", "TRAP", "LORD", "DUNGEON"] as const;
  let bought = true;
  while (bought) {
    bought = false;
    for (const b of branches) {
      const list = TALENTS.filter((x) => x.branch === b);
      const next = list.find((t, i) => (ranks[t.id] ?? 0) < t.maxRank && (i === 0 || (ranks[list[i - 1].id] ?? 0) >= list[i - 1].maxRank));
      if (!next) continue;
      const c = talentCost(next);
      if (c > budget) continue;
      budget -= c;
      ranks[next.id] = (ranks[next.id] ?? 0) + 1;
      bought = true;
    }
  }
  return ranks;
}

/** 덱 고르기: 상성 맞춤 (기본) — 출격 카드의 추천처럼 스테이지 적에 맞춰 바꿔 낀다. FIXED_DECK=1 이면 예전 고정 덱 */
const FIXED_DECK = process.env.FIXED_DECK === "1";

function typicalDeck(S: number, difficulty: Difficulty = "NORMAL"): Deck {
  const has = (id: MonsterId) => MONSTERS[id].unlock.afterStage < S;
  const hasT = (id: TrapId) => TRAPS[id].unlock.afterStage < S;
  const weights = stageThreatWeights(getStage(difficulty, S));
  // 목록 앞쪽일수록 기본 성능이 좋다 — 상성 x 성능 순으로 고른다
  const rank = <T extends string>(ids: T[], kind: "MONSTER" | "TRAP"): T[] =>
    FIXED_DECK
      ? ids
      : ids
          .map((id, i) => ({ id, v: cardScore({ kind, id } as CardRef, weights) * (1 - 0.07 * i) }))
          .sort((a, b) => b.v - a.v)
          .map((x) => x.id);
  const pick = (ids: MonsterId[], n: number) => rank(ids.filter(has), "MONSTER").slice(0, n);
  const SIDE_M: MonsterId[] = ["lich", "skeleton-mage", "spider"];
  const TRAP_ORDER: TrapId[] = ["arrow-turret", "crusher-wall", "lightning-trap", "flame-turret", "spike-floor", "poison-gas", "mine"];
  const PATH_M: MonsterId[] = ["dullahan", "troll", "mud-golem", "goblin"];
  const AIR_M: MonsterId[] = ["gargoyle", "vampire", "bat"];
  const base = (ids: MonsterId[], n: number) => ids.filter(has).slice(0, n);
  const M = (id: MonsterId): CardRef => ({ kind: "MONSTER", id });
  const T = (id: TrapId): CardRef => ({ kind: "TRAP", id });
  // 평소 덱 (예전 고정 덱)
  const cards: CardRef[] = [...base(PATH_M, 2).map(M), ...base(SIDE_M.slice(0, 2), 2).map(M), ...base(AIR_M, 1).map(M), ...TRAP_ORDER.filter(hasT).slice(0, 3).map(T)];
  if (!FIXED_DECK) {
    // 출격 카드의 추천을 보고 상성이 나쁜 카드를 최대 3장 바꿔 낀다 (같은 칸끼리: 길 위 몬스터 ↔ 길 위 몬스터, 공중 ↔ 공중, 나머지 ↔ 길옆 몬스터 · 함정)
    const group = (c: CardRef) => (c.kind === "MONSTER" ? (PATH_M.includes(c.id) ? "P" : AIR_M.includes(c.id) ? "A" : "S") : "S");
    const pool: CardRef[] = [...PATH_M.filter(has).map(M), ...AIR_M.filter(has).map(M), ...SIDE_M.filter(has).map(M), ...TRAP_ORDER.filter(hasT).map(T)];
    const key = (c: CardRef) => `${c.kind}:${c.id}`;
    const hasAir = airShare(weights) > 0;
    for (let n = 0; n < 3; n++) {
      let best: { i: number; c: CardRef; gain: number } | null = null;
      cards.forEach((c, i) => {
        // 비싼 핵심 카드(리치 · 듀라한 · 뱀파이어)는 상성이 나빠도 남긴다
        if (c.kind === "MONSTER" && MONSTERS[c.id].cost >= 150) return;
        const cur = cardScore(c, weights);
        for (const alt of pool) {
          if (group(alt) !== group(c) || cards.some((x) => key(x) === key(alt))) continue;
          // 비행 적이 나오면 대공 카드는 2장 아래로 줄이지 않는다
          if (hasAir && cardHitsAir(c) && !cardHitsAir(alt) && cards.filter(cardHitsAir).length <= 2) continue;
          const gain = cardScore(alt, weights) - cur;
          if (gain >= 0.2 && (!best || gain > best.gain)) best = { i, c: alt, gain };
        }
      });
      if (!best) break;
      cards[(best as { i: number }).i] = (best as { c: CardRef }).c;
    }
  }
  void rank;
  void pick;
  const lords = (Object.keys(LORDS) as LordId[]).filter((l) => LORDS[l].afterChapter * 4 < S);
  return { cards: cards.slice(0, 8), lord: lords[lords.length - 1] };
}

function typicalBranches(S: number): Record<string, Branch[]> {
  const out: Record<string, Branch[]> = {};
  if (S < 4) return out;
  for (const id of MONSTER_IDS) out[`MONSTER:${id}`] = S >= 10 ? ["A", "B"] : ["A"];
  for (const id of TRAP_IDS) out[`TRAP:${id}`] = S >= 10 ? ["A", "B"] : ["A"];
  return out;
}

/* ---------------------------- 봇 ---------------------------- */

interface Plan {
  card: CardRef;
  at: Vec2;
  uid?: number;
}

function defensePoints(s: BattleState): Vec2[] {
  const pts: Vec2[] = [];
  // 보조 코어 바로 앞 (경로 거리 순으로 가장 먼저 만나는 쪽)
  for (const c of s.map.subCores) {
    const r = s.map.routes.find((x) => x.subCores.some((k) => k.id === c.id))!;
    const at = r.subCores.find((k) => k.id === c.id)!.at;
    pts.push(routePoint(r, Math.max(0, at - 90)).pos);
  }
  // 메인 코어 앞
  const r0 = s.map.routes[0];
  pts.push(routePoint(r0, r0.length - 260).pos);
  return pts;
}

function sidePoint(s: BattleState, card: CardRef, near: Vec2, k: number): Vec2 | null {
  for (let rad = 100; rad <= 200; rad += 25)
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2 + k * 0.7;
      const p = { x: near.x + Math.cos(ang) * rad, y: near.y + Math.sin(ang) * rad };
      const q = resolvePlacement(s, card, p);
      if (q) return q;
    }
  return null;
}

function makePlan(s: BattleState): Plan[] {
  const w = stageThreatWeights(s.stage);
  // 상성 좋은 카드부터 짓는다 (고정 덱 모드는 예전 순서)
  const anyAir = airShare(w) > 0;
  const order = (c: CardRef) => cardFit(c, w) + (anyAir && cardHitsAir(c) ? 0.3 : 0);
  const deck = FIXED_DECK ? s.cfg.deck.cards : [...s.cfg.deck.cards].sort((a, b) => order(b) - order(a));
  const blockers = deck.filter((c) => c.kind === "MONSTER" && MONSTERS[c.id].zone === "PATH");
  const ranged = deck.filter((c) => (c.kind === "MONSTER" && MONSTERS[c.id].zone === "SIDE") || (c.kind === "TRAP" && TRAPS[c.id].zone === "SIDE"));
  const air = deck.filter((c) => c.kind === "MONSTER" && MONSTERS[c.id].zone === "AIR");
  const pathTraps = deck.filter((c) => c.kind === "TRAP" && TRAPS[c.id].zone === "PATH");
  const plan: Plan[] = [];
  const pts = defensePoints(s);
  pts.forEach((p, i) => {
    if (blockers[0]) plan.push({ card: blockers[i % blockers.length], at: nearestPathPoint(s.map.edges, p).point });
    if (ranged[0]) plan.push({ card: ranged[0], at: p });
    if (ranged[1]) plan.push({ card: ranged[1], at: p });
  });
  pts.forEach((p, i) => {
    if (blockers[1]) plan.push({ card: blockers[(i + 1) % blockers.length], at: nearestPathPoint(s.map.edges, { x: p.x + 30, y: p.y }).point });
    if (air[0]) plan.push({ card: air[0], at: p });
    if (pathTraps[0]) plan.push({ card: pathTraps[0], at: nearestPathPoint(s.map.edges, { x: p.x - 60, y: p.y }).point });
    if (ranged[2]) plan.push({ card: ranged[2], at: p });
  });
  return plan;
}

function botTick(s: BattleState, plan: Plan[], policy: Policy, t: { lastLord: number; k: number }) {
  // 1) 계획 배치
  for (const p of plan) {
    if (p.uid !== undefined) continue;
    if (placeBlock(s, p.card)) break;
    const zone = p.card.kind === "MONSTER" ? MONSTERS[p.card.id].zone : TRAPS[p.card.id].zone;
    const at = zone === "SIDE" ? sidePoint(s, p.card, p.at, t.k++) : resolvePlacement(s, p.card, p.at);
    if (!at) {
      p.uid = -1;
      continue;
    }
    const res = placeCard(s, p.card, at);
    if ("uid" in res) p.uid = res.uid;
    break;
  }
  // 2) 남는 마력으로 강화 (가장 낮은 단계부터)
  const allPlaced = plan.every((p) => p.uid !== undefined);
  const reserve = allPlaced ? 0 : 60;
  const owned = plan.filter((p) => p.uid !== undefined && p.uid >= 0);
  owned.sort((a, b) => tierOf(s, a.uid!) - tierOf(s, b.uid!));
  // 군주도 한 칸으로 취급 — 가장 낮은 단계의 개체와 같거나 낮으면 군주부터
  const minTier = owned.length ? tierOf(s, owned[0].uid!) : 1;
  const lordCost = lordUpgradeCost(s);
  if (owned.length >= 3 && lordCost !== null && s.lordTier <= minTier + 1 && s.mana - reserve >= lordCost) upgradeLord(s);
  else for (const p of owned) {
    const tier = tierOf(s, p.uid!);
    if (tier >= 4) continue;
    const branch: Branch | undefined = tier === 3 ? ((s.cfg.branches[`${p.card.kind}:${p.card.id}`] ?? [])[0] as Branch | undefined) : undefined;
    if (tier === 3 && !branch) continue;
    if (s.mana - reserve < upgradeCost(s, p.card, (tier + 1) as 1 | 2 | 3 | 4)) break;
    if (!upgradeBlock(s, p.uid!, branch)) upgrade(s, p.uid!, branch);
    break;
  }
  // 3) 보조 코어 재건
  for (const c of s.subCores) if (!rebuildBlock(s, c.id)) rebuildSubCore(s, c.id);
  // 4) 군주: 적이 가장 많은 방어 지점으로
  const lord = lordUnit(s);
  if (lord && !lord.dead && s.time - t.lastLord > 4) {
    t.lastLord = s.time;
    let best: Vec2 | null = null;
    let bestN = 0;
    for (const p of defensePoints(s)) {
      const n = s.units.filter((u) => u.side === "ENEMY" && Math.hypot(u.pos.x - p.x, u.pos.y - p.y) < 300).length;
      if (n > bestN) {
        bestN = n;
        best = p;
      }
    }
    if (best && Math.hypot(best.x - lord.post.x, best.y - lord.post.y) > 80) commandLord(s, best);
    for (const slot of [0, 1] as const) {
      if (castBlock(s, slot)) continue;
      let target: Vec2 | null = null;
      let n = 0;
      for (const e of s.units) {
        if (e.side !== "ENEMY") continue;
        const c = s.units.filter((o) => o.side === "ENEMY" && Math.hypot(o.pos.x - e.pos.x, o.pos.y - e.pos.y) < 90).length;
        if (c > n) {
          n = c;
          target = e.pos;
        }
      }
      if (target && n >= 3) castSkill(s, slot, target);
    }
  }
  // 5) 조기 호출
  if (policy === "GREEDY" && s.waveIdx > 0 && canCallWave(s)) callNextWave(s);
}

const BOT_BOON_ORDER = ["fury", "sharp", "command", "mana", "hide", "discount", "double", "pulse", "lordfury", "bounty", "blast", "rearm", "wall", "revive", "repair", "lordhp", "pack", "ignite", "greed", "merc"];
function botBoon(ids: string[]): number {
  let best = 0;
  for (let i = 1; i < ids.length; i++) if (BOT_BOON_ORDER.indexOf(ids[i]) < BOT_BOON_ORDER.indexOf(ids[best])) best = i;
  return best;
}

function tierOf(s: BattleState, uid: number): number {
  const u = s.units.find((x) => x.uid === uid);
  if (u) return u.tier;
  const t = s.traps.find((x) => x.uid === uid);
  return t ? t.tier : 9;
}

export function simulate(
  S: number,
  policy: Policy,
  difficulty: Difficulty = "NORMAL",
  dt = 1 / 20,
  onEvents?: (s: BattleState, ev: ReturnType<typeof drainEvents>) => void,
  seed = 777 + S,
  onStep?: (s: BattleState) => void,
) {
  const stage = getStage(difficulty, S);
  const s = createBattle({
    stage,
    deck: typicalDeck(S, difficulty),
    talents: typicalTalents(S, difficulty),
    branches: typicalBranches(S),
    features: { lordMove: true, lordSkill: true, earlyCall: true, rally: true, trapDelay: true, rebuild: true },
    seed,
  });
  const plan = makePlan(s);
  const t = { lastLord: -9, k: 0 };
  let acc = 0;
  while (!s.outcome && s.time < 60 * 40) {
    stepBattle(s, dt);
    // 웨이브 보상 카드 (12-17): 봇은 정해진 우선순위로 고른다. NO_BOONS=1 이면 고르지 않음(예전 곡선 비교용)
    if (s.run.offer) {
      if (process.env.NO_BOONS) s.run.offer = null;
      else pickBoon(s, botBoon(s.run.offer.map((p) => p.id)));
    }
    onStep?.(s);
    const ev = drainEvents(s);
    if (onEvents && ev.length) onEvents(s, ev);
    acc += dt;
    if (acc >= 0.25) {
      acc = 0;
      botTick(s, plan, policy, t);
    }
  }
  const victory = s.outcome === "VICTORY";
  const reward = computeReward({ S, difficulty, victory, lives: s.lives, earlyCalls: s.stats.earlyCalls, wavesCleared: wavesCleared(s) });
  return {
    S,
    policy,
    victory,
    lives: s.lives,
    minutes: s.time / 60,
    gold: reward.total,
    stars: reward.stars,
    kills: s.stats.kills,
    subLost: s.stats.subcoresLost,
    waves: s.waveIdx,
    lordDeaths: s.stats.lordDeaths,
    lordShare: s.stats.kills ? s.stats.lordKills / s.stats.kills : 0,
    lordTier: s.lordTier,
    calls: s.stats.earlyCalls,
    state: s,
  };
}

/* ---------------------------- 실행 ---------------------------- */

const isMain = process.argv[1]?.includes("simulateBalance");
if (isMain) {
  const arg = (k: string) => {
    const i = process.argv.indexOf(k);
    return i >= 0 ? process.argv[i + 1] : undefined;
  };
  const stages = (arg("--stages") ?? Array.from({ length: 20 }, (_, i) => i + 1).join(",")).split(",").map(Number);
  const dt = Number(arg("--dt") ?? 0.05);
  const diff = (arg("--difficulty") ?? "NORMAL") as Difficulty;
  console.log(`stage | policy | result | lives | min | waves | calls | gold | ★ | kills | subLost | lordDeaths | lord% | lordT`);
  for (const S of stages) {
    for (const policy of ["CALM", "GREEDY"] as Policy[]) {
      const t0 = Date.now();
      const r = simulate(S, policy, diff, dt);
      console.log(
        [
          `${Math.floor((S - 1) / 4) + 1}-${((S - 1) % 4) + 1}`,
          policy.padEnd(6),
          r.victory ? "WIN " : "LOSE",
          String(r.lives).padStart(2),
          r.minutes.toFixed(1),
          `${r.waves}/${waveCountFor(S)}`,
          String(r.calls).padStart(2),
          String(r.gold).padStart(5),
          r.stars,
          String(r.kills).padStart(3),
          r.subLost,
          r.lordDeaths,
          `${Math.round(r.lordShare * 100)}%`,
          r.lordTier,
          `${((Date.now() - t0) / 1000).toFixed(1)}s`,
        ].join(" | "),
      );
    }
  }
}
