/**
 * 가이드 카드 · 기능 개방 (SPEC_V4 §2.4)
 *
 * - 가이드 카드: 처음 마주치는 순간 한 번 뜬다. 카드가 떠 있는 동안 전투 시간이 멈춘다.
 * - 본 가이드는 세이브(seenGuides)에 남고, 설정 › [튜토리얼 다시 보기]로 초기화한다.
 * - 1-1 · 1-2 두 판에서 거의 모든 기능을 연다 (v4.2):
 *   1-1 (5웨이브) 소환·강화·카메라·조기 호출·군주 이동 → 1-2 (7웨이브) 군주 강화·스킬·보조 코어 재건·집결·발동 시점.
 */
import type { SaveData, StageDef } from "../types/game";
import { FEATURE_UNLOCK, LORD_RESPAWN_SEC, type Feature } from "./balance";
import { stageKey } from "./stages";

/* ------------------------------------------------------------------ */
/* 기능 개방                                                            */
/* ------------------------------------------------------------------ */

export function highestClearedNormal(save: Pick<SaveData, "stageRecords">): number {
  let best = 0;
  for (let S = 1; S <= 20; S++) {
    if (save.stageRecords[stageKey("NORMAL", S)]?.cleared) best = S;
    else break;
  }
  return best;
}

export function featureOpen(save: Pick<SaveData, "stageRecords">, f: Feature): boolean {
  return highestClearedNormal(save) >= FEATURE_UNLOCK[f];
}

export function battleFeatures(save: Pick<SaveData, "stageRecords">) {
  return {
    lordMove: featureOpen(save, "LORD_MOVE"),
    lordSkill: featureOpen(save, "LORD_SKILL"),
    rebuild: featureOpen(save, "SUBCORE_REBUILD"),
    earlyCall: featureOpen(save, "EARLY_CALL"),
    rally: featureOpen(save, "RALLY"),
    trapDelay: featureOpen(save, "TRAP_DELAY"),
  };
}

/* ------------------------------------------------------------------ */
/* 가이드 카드                                                          */
/* ------------------------------------------------------------------ */

export interface GuideDef {
  id: string;
  title: string;
  lines: string[];
}

export const GUIDES: GuideDef[] = [
  {
    id: "b-intro",
    title: "던전을 지켜라",
    lines: [
      "모험가들은 해골이 있는 입구에서 나와 길을 따라 메인 코어로 걸어가요.",
      "코어에 닿을 때마다 생명이 줄어요. 생명은 10 (영웅 난이도 5), 0이 되면 패배.",
      "두 손가락으로 확대·축소, 한 손가락으로 끌어 맵을 움직여요. 끝까지 축소하면 던전 전체가 보여요.",
    ],
  },
  {
    id: "b-place",
    title: "원형 메뉴로 소환",
    lines: [
      "빈 바닥을 누르면 원형 메뉴가 열려요. 길 위에는 몬스터와 매복 함정, 길옆에는 포탑과 원거리 몬스터를 둘 수 있어요.",
      "아이콘을 한 번 누르면 정보와 사거리가 보이고, 다시 누르면 소환해요.",
      "마력은 시간이 지나며 차고, 모험가를 처치하면 더 들어와요. 소환 수는 지휘 한도까지예요.",
    ],
  },
  {
    id: "b-upgrade",
    title: "마력 강화",
    lines: [
      "배치한 개체를 누르면 강화할 수 있어요. Ⅰ → Ⅱ → Ⅲ 단계로 갈수록 크고 강해져요.",
      "Ⅲ단계부터는 Ⅳ 두 갈래 중 하나로 진화해요. 갈래는 군단 화면에서 골드로 해금해요.",
      "회수하면 쓴 마력의 60%를 돌려받아요 (준비 시간에는 100%).",
    ],
  },
  {
    id: "b-skull",
    title: "웨이브 시작",
    lines: [
      "입구의 해골을 한 번 누르면 다음 웨이브 구성을, 다시 누르면 바로 불러요.",
      "준비 시간 40초가 지나면 웨이브 1이 저절로 시작돼요. 웨이브는 이번 판 5개, 1-2는 7개, 그다음부터 10개예요.",
    ],
  },
  {
    id: "b-lord-move",
    title: "군주 출격",
    lines: [
      "좌하단 초상화나 맵의 군주를 누른 뒤 땅을 누르면 그곳으로 달려가요.",
      "구멍이 난 곳으로 군주를 보내 막으세요. 군주는 몬스터보다 단단한 엘리트예요.",
    ],
  },
  {
    id: "b-lord",
    title: "군주 강화 · 스킬",
    lines: [
      "초상화 옆 강화 버튼으로 마력을 써서 군주를 Ⅰ→Ⅳ까지 키워요. 처음엔 약하지만 Ⅳ가 되면 가장 좋은 몬스터보다 강해요.",
      `쓰러져도 ${LORD_RESPAWN_SEC}초 뒤 코어에서 부활해요 (강화 단계는 유지). 싸우는 중엔 체력이 거의 안 차니 빼서 쉬게 하세요.`,
      "스킬 버튼을 누르면 시간이 느려지고, 맵을 눌러 시전해요.",
    ],
  },
  {
    id: "b-subcore",
    title: "갈림길의 보조 코어",
    lines: [
      "갈림길의 보조 코어는 마력 재생과 지휘 한도를 늘려 줘요.",
      "모험가가 그 곁을 지나면 공격받아요. 무너지면 그 보너스가 사라져요.",
      "무너진 보조 코어는 잔해를 눌러 마력으로 재건할 수 있어요.",
    ],
  },
  {
    id: "b-greed",
    title: "욕심의 대가",
    lines: [
      "현재 웨이브가 80% 나온 뒤에는 해골로 다음 웨이브를 일찍 부를 수 있어요.",
      "일찍 부르면 남은 시간만큼 마력과 스테이지 골드(회당 +3%, 최대 +30%)를 받아요.",
      "대신 웨이브가 겹쳐요. 진형이 버틸 수 있을 때만 욕심을 내세요.",
    ],
  },
  {
    id: "b-rally",
    title: "집결 깃발 · 발동 시점",
    lines: [
      "길 위 몬스터를 누르고 깃발을 고르면 지킬 지점을 옮길 수 있어요.",
      "지뢰 같은 매복 함정은 발동 시점(즉시~3초)을 골라 무리 한가운데서 터뜨릴 수 있어요.",
    ],
  },
  {
    id: "b-hero",
    title: "영웅 등장",
    lines: ["영웅은 강하고 특별한 능력을 지녀요. 통과하면 생명을 3 앗아가요.", "군주와 스킬로 집중 공격하세요."],
  },
  {
    id: "b-boss",
    title: "챕터 보스",
    lines: ["보스가 코어에 닿으면 남은 생명과 상관없이 즉시 패배해요.", "보스를 쓰러뜨리면 그 챕터의 군주를 군단 화면에서 살 수 있어요."],
  },
  {
    id: "w-world",
    title: "월드맵",
    lines: ["스테이지를 골라 출격해요. 보상은 골드와 별이에요.", "골드로 새 몬스터·함정 해금, Ⅳ 갈래, 새 군주, 외형을 사요. 별은 특성 트리에 써요."],
  },
  {
    id: "w-legion",
    title: "군단",
    lines: ["덱에는 몬스터와 함정을 합쳐 8장까지 넣을 수 있어요.", "영구 강화는 없어요. 전투에서 마력으로 키우는 게임이에요."],
  },
  {
    id: "w-talent",
    title: "특성 트리",
    lines: ["클리어로 얻은 별로 4갈래 트리를 위에서부터 차례로 열어요. 별은 기록에서 깎이지 않아요.", "초기화는 무료이고 쓴 별을 모두 돌려받아요. 마음껏 실험하세요."],
  },
];

export const ALL_GUIDE_IDS = GUIDES.map((g) => g.id);

export function guideById(id: string): GuideDef | undefined {
  return GUIDES.find((g) => g.id === id);
}

/** 스테이지 시작 시 띄울 가이드 순서 */
export function introGuidesFor(stage: StageDef): string[] {
  if (stage.difficulty !== "NORMAL") return [];
  switch (stage.index) {
    case 1:
      /* 12-17: 카드 4장을 없애고 1-1 판 안 단계 안내(BattleScene tutorialStep)로 하나씩 직접 해 보게 함 */
      return [];
    case 2:
      return ["b-lord", "b-subcore", "b-rally"];
    default:
      return [];
  }
}
