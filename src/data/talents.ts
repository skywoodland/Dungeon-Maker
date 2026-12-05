/**
 * 특성 트리 4갈래 (SPEC §8.3) — 클리어로 얻은 별로 랭크를 올린다. 위 노드에 1점 이상 있어야 아래 노드가 열린다.
 * 별은 깎이지 않는다: 쓸 수 있는 별 = 모든 스테이지 기록의 별 합계 − 특성에 쓴 별.
 */

import type { StageRecord, TalentBranch, TalentDef, TalentId, TalentRanks } from "../types/game";

/** 갈래 안 위치(0~5)별 랭크당 별 비용 — 전부 찍으면 91★ (일반 60★ + 영웅 60★ = 최대 120★) */
export const TALENT_STAR_BY_TIER = [1, 1, 2, 2, 3, 4] as const;

export const TALENT_BRANCHES: { id: TalentBranch; name: string; color: string; desc: string }[] = [
  { id: "LEGION", name: "군단", color: "#f87171", desc: "몬스터 HP · 공격력 · 지휘 · 부활" },
  { id: "TRAP", name: "함정", color: "#fbbf24", desc: "포탑 · 매복 · 비용" },
  { id: "LORD", name: "군주", color: "#a78bfa", desc: "군주 체력 · 회복 · 스킬 트리" },
  { id: "DUNGEON", name: "던전", color: "#34d399", desc: "마력 · 보조 코어 · 조기 호출" },
];

export const TALENTS: TalentDef[] = [
  { id: "legion-hp", branch: "LEGION", name: "단단한 가죽", desc: "몬스터 HP +8%", maxRank: 3, cost: 300, value: 0.08 },
  { id: "legion-atk", branch: "LEGION", name: "날카로운 발톱", desc: "몬스터 공격력 +8%", maxRank: 3, cost: 400, value: 0.08 },
  { id: "legion-command", branch: "LEGION", name: "지휘 확장", desc: "지휘 한도 +2", maxRank: 2, cost: 700, value: 2 },
  { id: "legion-respawn", branch: "LEGION", name: "빠른 부활", desc: "몬스터 부활 대기 -20%", maxRank: 2, cost: 800, value: 0.2 },
  { id: "legion-block", branch: "LEGION", name: "철벽", desc: "저지형 몬스터 저지 +1", maxRank: 1, cost: 1500, value: 1 },
  { id: "legion-iv", branch: "LEGION", name: "군단의 함성", desc: "Ⅳ 강화 비용 -20%", maxRank: 1, cost: 2000, value: 0.2 },

  { id: "trap-atk", branch: "TRAP", name: "강철 촉", desc: "포탑 공격력 +10%", maxRank: 3, cost: 300, value: 0.1 },
  { id: "trap-rearm", branch: "TRAP", name: "빠른 장전", desc: "매복 재장전 -15%", maxRank: 2, cost: 500, value: 0.15 },
  { id: "trap-hp", branch: "TRAP", name: "보강 판금", desc: "포탑 HP +25%", maxRank: 2, cost: 600, value: 0.25 },
  { id: "trap-aoe", branch: "TRAP", name: "넓은 폭발", desc: "함정 광역 +15%", maxRank: 2, cost: 800, value: 0.15 },
  { id: "trap-cost", branch: "TRAP", name: "값싼 부품", desc: "함정 비용 -10%", maxRank: 2, cost: 1000, value: 0.1 },
  { id: "trap-double", branch: "TRAP", name: "연쇄 반응", desc: "매복 함정 20% 확률로 두 번 발동", maxRank: 1, cost: 2000, value: 0.2 },

  { id: "lord-hp", branch: "LORD", name: "강인함", desc: "군주 HP +10%", maxRank: 3, cost: 300, value: 0.1 },
  { id: "lord-regen", branch: "LORD", name: "재생", desc: "군주 자동 회복 +0.15%/초", maxRank: 2, cost: 500, value: 0.0015 },
  { id: "lord-respawn", branch: "LORD", name: "불멸의 의지", desc: "군주 부활 -10초", maxRank: 2, cost: 800, value: 10 },
  { id: "lord-skill1", branch: "LORD", name: "스킬 1 숙련", desc: "스킬 1 위력 +25%", maxRank: 2, cost: 900, value: 0.25 },
  { id: "lord-skill2", branch: "LORD", name: "스킬 2 숙련", desc: "스킬 2 위력 +25%", maxRank: 2, cost: 900, value: 0.25 },
  { id: "lord-cd", branch: "LORD", name: "각성", desc: "스킬 대기 -20%", maxRank: 1, cost: 2500, value: 0.2 },

  { id: "dungeon-regen", branch: "DUNGEON", name: "마력 샘", desc: "마력 재생 +0.15/초", maxRank: 3, cost: 300, value: 0.15 },
  { id: "dungeon-start", branch: "DUNGEON", name: "비축", desc: "시작 마력 +40", maxRank: 3, cost: 400, value: 40 },
  { id: "dungeon-bounty", branch: "DUNGEON", name: "현상금", desc: "처치 마력 +10%", maxRank: 2, cost: 600, value: 0.1 },
  { id: "dungeon-subcore", branch: "DUNGEON", name: "보조 코어 강화", desc: "보조 코어 HP +30%", maxRank: 2, cost: 700, value: 0.3 },
  { id: "dungeon-greed", branch: "DUNGEON", name: "탐욕", desc: "조기 호출 마력 +25%", maxRank: 2, cost: 900, value: 0.25 },
  { id: "dungeon-lives", branch: "DUNGEON", name: "수호 결계", desc: "생명 +3", maxRank: 1, cost: 2500, value: 3 },
];

export const TALENT_MAP: Record<TalentId, TalentDef> = Object.fromEntries(TALENTS.map((t) => [t.id, t])) as Record<TalentId, TalentDef>;

export function talentsOf(branch: TalentBranch): TalentDef[] {
  return TALENTS.filter((t) => t.branch === branch);
}

/** 랭크 r → r+1 별 비용 (갈래 아래쪽 노드일수록 비싸다) */
export function talentCost(t: TalentDef, _rank?: number): number {
  const i = talentsOf(t.branch).findIndex((x) => x.id === t.id);
  return TALENT_STAR_BY_TIER[Math.max(0, Math.min(TALENT_STAR_BY_TIER.length - 1, i))];
}

/** 예전(골드 특성) 저장의 랭크를 골드로 환산 — 저장 v2 이전 특성 환불용 */
export function legacyTalentGold(ranks: TalentRanks): number {
  let sum = 0;
  for (const t of TALENTS) {
    const r = Math.max(0, Math.min(t.maxRank, Math.floor(ranks[t.id] ?? 0)));
    for (let k = 0; k < r; k++) sum += Math.round(t.cost * (1 + 0.5 * k));
  }
  return sum;
}

/** 지금까지 얻은 별 합계 (일반 + 영웅, 스테이지마다 최고 기록) */
export function starsEarned(records: Partial<Record<string, StageRecord>>): number {
  let n = 0;
  for (const r of Object.values(records)) n += Math.max(0, Math.min(3, r?.stars ?? 0));
  return n;
}

/** 이 노드를 올릴 수 있는가 — 같은 갈래 바로 위 노드에 1점 이상 */
export function talentAvailable(ranks: TalentRanks, id: TalentId): boolean {
  const t = TALENT_MAP[id];
  const list = talentsOf(t.branch);
  const i = list.findIndex((x) => x.id === id);
  if (i <= 0) return true;
  return (ranks[list[i - 1].id] ?? 0) > 0;
}

/** 랭크 r일 때 누적 효과 문구 — "몬스터 HP +8%" × 3 → "몬스터 HP +24%" */
export function talentTotalText(t: TalentDef, rank: number): string {
  return t.desc.replace(/(\d+(?:\.\d+)?)/, (m) => {
    const v = Math.round(parseFloat(m) * rank * 100) / 100;
    return String(v);
  });
}

/** 잠긴 이유 — 바로 위 노드 이름 */
export function talentLockReason(ranks: TalentRanks, id: TalentId): string | null {
  if (talentAvailable(ranks, id)) return null;
  const t = TALENT_MAP[id];
  const list = talentsOf(t.branch);
  const i = list.findIndex((x) => x.id === id);
  return `「${list[i - 1].name}」에 1점 이상 찍으면 열려요`;
}

export function talentSpent(ranks: TalentRanks): number {
  let sum = 0;
  for (const t of TALENTS) {
    const r = ranks[t.id] ?? 0;
    for (let k = 0; k < r; k++) sum += talentCost(t, k);
  }
  return sum;
}

/** 전투에서 쓰는 특성 합산치 */
export interface TalentEffects {
  monsterHp: number;
  monsterAtk: number;
  command: number;
  respawnMul: number;
  blockAdd: number;
  ivCostMul: number;
  turretAtk: number;
  rearmMul: number;
  turretHp: number;
  trapAoe: number;
  trapCostMul: number;
  trapDouble: number;
  lordHp: number;
  lordRegen: number;
  lordRespawn: number;
  skillPower: [number, number];
  skillCdMul: number;
  manaRegen: number;
  startMana: number;
  bounty: number;
  subcoreHp: number;
  greed: number;
  lives: number;
}

export function talentEffects(ranks: TalentRanks): TalentEffects {
  const v = (id: TalentId) => (ranks[id] ?? 0) * TALENT_MAP[id].value;
  return {
    monsterHp: 1 + v("legion-hp"),
    monsterAtk: 1 + v("legion-atk"),
    command: v("legion-command"),
    respawnMul: 1 - v("legion-respawn"),
    blockAdd: v("legion-block"),
    ivCostMul: 1 - v("legion-iv"),
    turretAtk: 1 + v("trap-atk"),
    rearmMul: 1 - v("trap-rearm"),
    turretHp: 1 + v("trap-hp"),
    trapAoe: 1 + v("trap-aoe"),
    trapCostMul: 1 - v("trap-cost"),
    trapDouble: v("trap-double"),
    lordHp: 1 + v("lord-hp"),
    lordRegen: v("lord-regen"),
    lordRespawn: v("lord-respawn"),
    skillPower: [1 + v("lord-skill1"), 1 + v("lord-skill2")],
    skillCdMul: 1 - v("lord-cd"),
    manaRegen: v("dungeon-regen"),
    startMana: v("dungeon-start"),
    bounty: 1 + v("dungeon-bounty"),
    subcoreHp: 1 + v("dungeon-subcore"),
    greed: 1 + v("dungeon-greed"),
    lives: v("dungeon-lives"),
  };
}
