import type { MaterialCategory, MaterialDef, MaterialId } from "../types/game";

/**
 * 기본 재료 16종 (등급 없음)
 *
 * weight = 60개 1차 레시피(재료 슬롯 총 120개)에서 해당 재료가 등장하는 횟수.
 * 등장 빈도에 정비례하므로, 가중치 랜덤으로 지급하면 조합 가능한 쌍이 고르게 나온다.
 */
export const MATERIALS: MaterialDef[] = [
  /* ---------------- 원소 (5) ---------------- */
  {
    id: "fire",
    name: "불씨",
    emoji: "🔥",
    category: "element",
    description: "모든 화염 계열의 근원.",
    weight: 10,
  },
  {
    id: "water",
    name: "물",
    emoji: "💧",
    category: "element",
    description: "둔화와 전도의 매개체.",
    weight: 7,
  },
  {
    id: "lightning",
    name: "번개",
    emoji: "⚡",
    category: "element",
    description: "경직과 연쇄 피해를 부르는 전격.",
    weight: 6,
  },
  {
    id: "poison",
    name: "독",
    emoji: "☠️",
    category: "element",
    description: "방어를 무시하는 지속 피해.",
    weight: 8,
  },
  {
    id: "dark",
    name: "어둠",
    emoji: "🌑",
    category: "element",
    description: "흑마법과 영혼 역할을 통합한 어둠의 정수.",
    weight: 9,
  },

  /* ---------------- 구조/장치 (5) ---------------- */
  {
    id: "wood",
    name: "나무",
    emoji: "🪵",
    category: "structure",
    description: "목재와 상자 역할을 통합한 기본 자재.",
    weight: 7,
  },
  {
    id: "stone",
    name: "돌",
    emoji: "🪨",
    category: "structure",
    description: "무겁고 단단한 석재.",
    weight: 7,
  },
  {
    id: "iron",
    name: "철",
    emoji: "⛓️",
    category: "structure",
    description: "칼날과 동전 역할을 통합한 금속.",
    weight: 7,
  },
  {
    id: "rope",
    name: "밧줄",
    emoji: "🧵",
    category: "structure",
    description: "발동 장치와 활시위에 쓰인다.",
    weight: 5,
  },
  {
    id: "gear",
    name: "태엽",
    emoji: "⚙️",
    category: "structure",
    description: "자동 발사 장치의 핵심 부품.",
    weight: 6,
  },

  /* ---------------- 생물 (4) ---------------- */
  {
    id: "bone",
    name: "뼈",
    emoji: "🦴",
    category: "creature",
    description: "언데드 소환의 기반.",
    weight: 8,
  },
  {
    id: "slime",
    name: "점액",
    emoji: "🟢",
    category: "creature",
    description: "슬라임과 끈적한 함정의 재료.",
    weight: 6,
  },
  {
    id: "wing",
    name: "날개",
    emoji: "🪶",
    category: "creature",
    description: "공중 몬스터를 만드는 재료.",
    weight: 11,
  },
  {
    id: "claw",
    name: "발톱",
    emoji: "🐾",
    category: "creature",
    description: "야수형 지상 몬스터의 재료.",
    weight: 11,
  },

  /* ---------------- 특수 (2) ---------------- */
  {
    id: "mana",
    name: "마력석",
    emoji: "🔮",
    category: "special",
    description: "마법진과 마력 장치의 동력원.",
    weight: 7,
  },
  {
    id: "powder",
    name: "화약",
    emoji: "💣",
    category: "special",
    description: "폭발형 함정과 자폭 유닛의 재료.",
    weight: 5,
  },
];

export const MATERIAL_BY_ID: Record<MaterialId, MaterialDef> = Object.fromEntries(
  MATERIALS.map((m) => [m.id, m]),
) as Record<MaterialId, MaterialDef>;

export const MATERIAL_CATEGORY_LABEL: Record<MaterialCategory, string> = {
  element: "원소",
  structure: "구조/장치",
  creature: "생물",
  special: "특수",
};

export const TOTAL_MATERIAL_WEIGHT = MATERIALS.reduce((sum, m) => sum + m.weight, 0);

/**
 * 가중치 기반 랜덤 재료 지급
 * @param count 지급 개수
 * @param random 0~1 난수 생성기 (시드 고정 테스트용으로 주입 가능)
 */
export function rollMaterials(count: number, random: () => number = Math.random): MaterialId[] {
  const result: MaterialId[] = [];
  for (let i = 0; i < count; i++) {
    let roll = random() * TOTAL_MATERIAL_WEIGHT;
    let picked = MATERIALS[MATERIALS.length - 1];
    for (const m of MATERIALS) {
      roll -= m.weight;
      if (roll < 0) {
        picked = m;
        break;
      }
    }
    result.push(picked.id);
  }
  return result;
}
