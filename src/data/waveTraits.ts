/**
 * 웨이브 특성 고정표 (SPEC_V3 §9.3)
 *
 * - 랜덤이 아닌 고정값. 챕터당 4스테이지(3·5·7·8층) × 1웨이브.
 * - 한 스테이지에는 특성이 최대 1개. 1-1 ~ 1-2에는 없음.
 * - 영웅 난이도도 같은 편성이므로 같은 특성이 붙는다.
 */

import type { AdventurerId, WaveTrait, WaveTraitKind } from "../types/game";

export interface WaveTraitEntry {
  /** 스테이지 번호 S (1~40) */
  stage: number;
  /** 웨이브 (1부터) */
  wave: number;
  trait: WaveTrait;
}

const t = (stage: number, wave: number, job: AdventurerId, kind: WaveTraitKind): WaveTraitEntry => ({ stage, wave, trait: { kind, job } });

export const WAVE_TRAITS: WaveTraitEntry[] = [
  // Ch.1
  t(3, 4, "mage", "TRAP_SIGHT"),
  t(5, 5, "archer", "TURRET_HUNT"),
  t(7, 6, "knight", "HASTE"),
  t(8, 6, "paladin", "TURRET_HUNT"),
  // Ch.2
  t(11, 4, "archer", "TRAP_SIGHT"),
  t(13, 5, "mage", "TARGET_RANGED"),
  t(15, 6, "paladin", "TARGET_RANGED"),
  t(16, 6, "ranger", "TRAP_SIGHT"),
  // Ch.3
  t(19, 4, "knight", "HASTE"),
  t(21, 5, "mage", "TRAP_SIGHT"),
  t(23, 6, "paladin", "TARGET_RANGED"),
  t(24, 6, "archmage", "TURRET_HUNT"),
  // Ch.4
  t(27, 4, "paladin", "TURRET_HUNT"),
  t(29, 5, "ranger", "TARGET_RANGED"),
  t(31, 6, "archer", "TRAP_SIGHT"),
  t(32, 6, "knight", "HASTE"),
  // Ch.5
  t(35, 4, "mage", "TRAP_SIGHT"),
  t(37, 5, "ranger", "TURRET_HUNT"),
  t(39, 6, "archmage", "TARGET_RANGED"),
  t(40, 6, "paladin", "TARGET_RANGED"),
];

/** 이동속도 배율 (HASTE) */
export const HASTE_MULTIPLIER = 1.3;
/** 터렛 대상 피해 배율 (TURRET_HUNT) */
export const TRAIT_TURRET_BONUS = 1.5;

export function traitFor(stage: number, wave: number): WaveTrait | undefined {
  return WAVE_TRAITS.find((e) => e.stage === stage && e.wave === wave)?.trait;
}

export function hasTrait(stage: number): boolean {
  return WAVE_TRAITS.some((e) => e.stage === stage);
}

export const JOB_NAME: Record<AdventurerId, string> = {
  knight: "기사",
  archer: "궁수",
  mage: "마법사",
  healer: "힐러",
  paladin: "팔라딘",
  ranger: "레인저",
  archmage: "대마법사",
  saint: "성녀",
};

/** "마법사가 모든 함정을 꿰뚫어 봅니다" */
export function traitText(trait: WaveTrait): string {
  const j = JOB_NAME[trait.job];
  const josa = /[가-힣]$/.test(j) && (j.charCodeAt(j.length - 1) - 0xac00) % 28 !== 0 ? "이" : "가";
  switch (trait.kind) {
    case "TRAP_SIGHT":
      return `${j}${josa} 숨은 함정을 꿰뚫어 보고 해체합니다`;
    case "TURRET_HUNT":
      return `${j}${josa} 터렛부터 노립니다 (터렛 피해 1.5배)`;
    case "TARGET_RANGED":
      return `${j}${josa} 원거리 몬스터부터 공격합니다`;
    case "HASTE":
      return `${j}${josa} 돌격합니다 (이동속도 +30%)`;
  }
}

export function traitShort(trait: WaveTrait): string {
  const j = JOB_NAME[trait.job];
  switch (trait.kind) {
    case "TRAP_SIGHT":
      return `${j} 함정 감지`;
    case "TURRET_HUNT":
      return `${j} 터렛 사냥`;
    case "TARGET_RANGED":
      return `${j} 원거리 우선`;
    case "HASTE":
      return `${j} 돌격`;
  }
}
