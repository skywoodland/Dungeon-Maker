/**
 * 단계별 가이드 (SPEC_V3 §2.4)
 *
 * - 가이드 카드: 처음 마주치는 순간 한 번 뜬다. 카드가 떠 있는 동안 전투 시간이 멈춘다.
 * - 행동 가이드(action): 카드를 닫은 뒤에도 안내한 행동을 할 때까지 시간이 멈춘 채 대상만 강조한다.
 * - 본 가이드는 세이브(seenGuides)에 남고, 설정 › [튜토리얼 다시 보기]로 초기화한다.
 *
 * 전투 기능은 1챕터 초반 층마다 하나씩 열린다 (§2.4.3): 1-1 배치 · 실시간 소환 → 1-2 군주 이동 → 1-3 군주 스킬 → 1-4 웨이브 조기 호출.
 */
import type { GimmickId, SaveData, StageDef } from "../types/game";
import { LORD_RESPAWN_SEC, shownSec } from "./balance";
import { GIMMICK_INFO, isStageCleared } from "./stages";

/* ------------------------------------------------------------------ */
/* 단계별 기능 개방                                                      */
/* ------------------------------------------------------------------ */

export type BattleFeature = "LORD_MOVE" | "SKILLS" | "EARLY_CALL";

/** 기능이 처음 열리는 일반 스테이지 번호 (직전 일반 스테이지를 클리어하면 열린다) */
export const FEATURE_STAGE: Record<BattleFeature, number> = {
  LORD_MOVE: 2,
  SKILLS: 3,
  EARLY_CALL: 4,
};

export const FEATURE_NAME: Record<BattleFeature, string> = {
  LORD_MOVE: "군주 이동",
  SKILLS: "군주 스킬",
  EARLY_CALL: "웨이브 조기 호출",
};

export function featureOpen(save: Pick<SaveData, "stageRecords">, f: BattleFeature): boolean {
  return isStageCleared(save, "NORMAL", FEATURE_STAGE[f] - 1);
}

export type FeatureFlags = Record<BattleFeature, boolean>;

export function featureFlags(save: Pick<SaveData, "stageRecords">): FeatureFlags {
  return { LORD_MOVE: featureOpen(save, "LORD_MOVE"), SKILLS: featureOpen(save, "SKILLS"), EARLY_CALL: featureOpen(save, "EARLY_CALL") };
}

/** 잠긴 기능 안내 문구 (예: `1-3 개방`) */
export const featureLockLabel = (f: BattleFeature) => `1-${FEATURE_STAGE[f]} 개방`;

/* ------------------------------------------------------------------ */
/* 가이드 카드                                                          */
/* ------------------------------------------------------------------ */

/** 행동 가이드가 강조하는 대상 */
export type GuideTarget = "DOCK" | "MAP" | "SKILL" | "CALL";

export interface GuideDef {
  id: string;
  title: string;
  lines: string[];
  /** 있으면 카드를 닫은 뒤에도 이 행동을 할 때까지 시간이 멈춘다 */
  action?: { hint: string; target: GuideTarget };
}

const respawn = Math.round(shownSec(LORD_RESPAWN_SEC));

export const GUIDES = {
  /* ── 배치 화면 ── */
  "deploy-intro": {
    id: "deploy-intro",
    title: "던전을 지켜라",
    lines: [
      "모험가들은 왼쪽 입구로 들어와 오른쪽 끝의 던전 코어를 노립니다.",
      "코어에 닿은 모험가 1명마다 코어 HP가 줄고, 0이 되면 패배합니다.",
      "먼저 시작 마력으로 몬스터를 배치하세요. 점선 원이 추천 위치예요. 다 놓으면 [전투 시작]!",
    ],
  },
  /* ── 전투: 흐름 ── */
  "battle-intro": {
    id: "battle-intro",
    title: "전투 화면 읽기",
    lines: [
      "위쪽: 지금 웨이브 / 전체 웨이브, 던전 코어 HP, 다음 웨이브까지 남은 시간.",
      "아래 왼쪽 마력: 시간이 지나면 차고, 모험가를 처치하면 더 찹니다 (+1 마력 표시).",
      "배속은 1x · 1.5x · 2x. 처음엔 1x로 흐름을 익혀 보세요.",
    ],
  },
  summon: {
    id: "summon",
    title: "실시간 소환",
    lines: [
      "마력이 모였습니다. 전투 중에도 카드를 끌어 몬스터를 더 부를 수 있어요.",
      "카드 왼쪽 위 숫자는 마력, 오른쪽 위는 지휘력. 지금 못 쓰는 카드에는 이유가 표시돼요.",
      "놓은 몬스터를 탭하면 [회수] — 마력 60%를 돌려받습니다.",
    ],
    action: { hint: "카드를 위로 끌어 바닥에 놓아 소환하세요", target: "DOCK" },
  },
  "command-full": {
    id: "command-full",
    title: "지휘 한도",
    lines: [
      "마력 아래 '지휘'가 가득 찼어요. 한 번에 거느릴 수 있는 군단 크기입니다.",
      "몬스터가 쓰러지거나 함정이 터지면 지휘력이 돌아오고, 회수해도 돌아옵니다.",
    ],
  },
  "core-hit": {
    id: "core-hit",
    title: "코어가 공격받았어요",
    lines: [
      "모험가가 코어에 닿으면 코어 HP가 줄어요 (기본 1 · 영웅 2 · 층 보스는 즉시 패배).",
      "한 명도 통과시키지 않으면 별 ★2. 뚫린 길목 앞에 몬스터를 더 놓아 보세요.",
    ],
  },
  /* ── 전투: 층별로 열리는 기능 ── */
  "lord-move": {
    id: "lord-move",
    title: "새 기능 · 군주 지휘",
    lines: [
      "코어 앞 금색 링이 당신의 군주입니다. 이제 직접 움직일 수 있어요.",
      "카드를 들지 않은 채 빈 바닥을 탭하면 군주가 그곳으로 달려가 싸웁니다.",
      `쓰러져도 패배가 아니에요. 약 ${respawn}초 뒤 코어 앞에서 부활합니다.`,
    ],
    action: { hint: "빈 바닥을 탭해 군주를 보내세요", target: "MAP" },
  },
  skill: {
    id: "skill",
    title: "새 기능 · 군주 스킬",
    lines: [
      "오른쪽 아래 보라색 버튼이 군주 스킬입니다. 재사용 대기가 끝날 때마다 다시 쓸 수 있어요.",
      "누르면 조준 모드(시간이 느려짐) → 맵을 터치해 시전. 사냥의 포효처럼 누르자마자 발동하는 스킬도 있어요.",
    ],
    action: { hint: "빛나는 스킬 버튼을 눌러 시전하세요", target: "SKILL" },
  },
  "early-call": {
    id: "early-call",
    title: "새 기능 · 웨이브 조기 호출",
    lines: [
      "지금 웨이브가 모두 나오면 [다음 웨이브] 버튼이 켜집니다.",
      "일찍 부르면 남은 대기 시간만큼 보너스 마력! 대신 적이 겹쳐 몰려올 수 있어요.",
    ],
    action: { hint: "[다음 웨이브]를 눌러 보세요", target: "CALL" },
  },
  /* ── 전투: 처음 보는 상황 ── */
  trait: {
    id: "trait",
    title: "웨이브 특성",
    lines: [
      "이번 웨이브에는 특성이 붙은 모험가가 있어요 (함정 감지 · 터렛 사냥 · 원거리 우선 · 돌격).",
      "배치 화면의 [웨이브] 미리보기에서 어느 웨이브에 붙는지 미리 볼 수 있습니다.",
    ],
  },
  hero: {
    id: "hero",
    title: "영웅 등장",
    lines: [
      "영웅은 일반 모험가보다 훨씬 강하고, 코어에 닿으면 피해 2. 층 보스는 닿는 순간 패배입니다.",
      "몬스터를 길목에 모으고 군주 스킬을 아껴 두었다가 쓰세요. 처치하면 마력 +4.",
    ],
  },
  "lord-down": {
    id: "lord-down",
    title: "군주가 쓰러졌어요",
    lines: [`패배가 아닙니다. 약 ${respawn}초 뒤 코어 앞에서 부활해요.`, "그동안은 스킬을 쓸 수 없으니 몬스터를 더 소환해 버티세요."],
  },
  /* ── 씬 ── */
  "stage-flow": {
    id: "stage-flow",
    title: "첫 승리를 축하해요",
    lines: [
      "별 ★3 조건: 클리어 · 코어 피해 0 · 스테이지 임무. 다시 도전해 별을 채울 수 있어요.",
      "다음 층마다 새 기능이 하나씩 열립니다 — 1-2 군주 이동 · 1-3 군주 스킬 · 1-4 웨이브 조기 호출.",
      "막히면 [군단]에서 몬스터를 키우세요. 별을 모으면 [유물], 매일 [일일 임무] 보상도 있어요.",
    ],
  },
  "barracks-intro": {
    id: "barracks-intro",
    title: "군단",
    lines: [
      "전투에 나간 몬스터와 군주는 경험치를 얻어 레벨업합니다. 골드 [훈련]으로 바로 채울 수도 있어요.",
      "Lv.10이 되면 상위 몬스터가 열리고, 진화 갈래 둘 중 하나를 골라 진화할 수 있어요.",
      "덱: 몬스터 6종 + 함정 2종 + 군주 1명을 골라 전투에 가져갑니다.",
    ],
  },
} satisfies Record<string, GuideDef>;

export type GuideId = keyof typeof GUIDES;

/** 기믹 가이드 — 그 기믹이 처음 나오는 스테이지의 배치 화면에서 */
const GIMMICK_TIP: Record<GimmickId, string> = {
  MANA_WELL: "군주를 샘으로 보내 세워 두면 마력이 두 배로 찹니다.",
  LAVA: "분출 직전에 바닥이 붉게 빛나요. 분출구 바로 위에는 몬스터를 두지 마세요.",
  ROCKFALL: "떨어지기 직전 그림자 원이 나타나요. 아군도 맞으니 뭉쳐 있지 않게 하세요.",
  DARK: "원거리 몬스터의 사거리가 줄어요. 근접 몬스터와 함정 위주로 막아 보세요.",
};

export function gimmickGuide(id: GimmickId): GuideDef {
  const g = GIMMICK_INFO[id];
  return { id: `gimmick-${id}`, title: `스테이지 기믹 · ${g.name}`, lines: [g.description, GIMMICK_TIP[id]] };
}

export function guideById(id: string): GuideDef | null {
  if (id in GUIDES) return GUIDES[id as GuideId];
  if (id.startsWith("gimmick-")) {
    const g = id.slice("gimmick-".length) as GimmickId;
    if (g in GIMMICK_INFO) return gimmickGuide(g);
  }
  return null;
}

/** 모든 가이드 id (건너뛰기용) */
export const ALL_GUIDE_IDS: string[] = [...Object.keys(GUIDES), ...(Object.keys(GIMMICK_INFO) as GimmickId[]).map((g) => `gimmick-${g}`)];

/** 배치 화면을 열 때 보여 줄 가이드 (순서대로) */
export function deployGuides(stage: StageDef): string[] {
  const out: string[] = ["deploy-intro"];
  if (stage.gimmick) out.push(`gimmick-${stage.gimmick}`);
  return out;
}
