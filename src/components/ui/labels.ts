import type { EnemyClass, MonsterRole, TrapKind, Zone } from "@/types/game";

export const ZONE_LABEL: Record<Zone, string> = { PATH: "길 위", SIDE: "길옆", AIR: "공중" };

export const ROLE_LABEL: Record<MonsterRole, string> = {
  BLOCKER: "저지",
  RANGED: "원거리",
  FLYER: "비행",
  LEAPER: "매복",
  SUMMONER: "소환",
  DIVER: "급습",
};

export const TRAP_KIND_LABEL: Record<TrapKind, string> = { TURRET: "포탑", AMBUSH: "매복", FLOOR: "바닥", CRUSHER: "압착" };

export const ENEMY_CLASS_LABEL: Record<EnemyClass, string> = { BASIC: "일반", HERO: "영웅", BOSS: "보스" };

export function stageLabelS(S: number): string {
  return `${Math.ceil(S / 4)}-${((S - 1) % 4) + 1}`;
}
