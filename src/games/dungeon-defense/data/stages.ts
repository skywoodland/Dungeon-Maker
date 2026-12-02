import type { StageDef, TileChar } from "../types/game";

/**
 * 1~10단계 고정 던전 스테이지
 *
 * 타일 범례 ('../types/game' TileChar 참고)
 *   '#' 벽   '.' 복도   'E' 침입구   'T' 던전 코어   'f' 페이크 룸
 *
 * 설계 원칙
 * - 맵 크기 8x6 → 13x9 로 점진 확장
 * - 지급 재료 10 → 26 개
 * - 1단계 전사+궁수 튜토리얼 → 4~6단계 도적·성직자·성기사 데뷔 → 8~10단계 패스파인더 포함 풀파티
 */
export const STAGES: StageDef[] = [
  {
    stage: 1,
    name: "지하 창고",
    description: "한 줄기 구불구불한 복도. 함정과 몬스터 배치의 기본을 익히는 튜토리얼.",
    width: 8,
    height: 6,
    layout: [
      "########",
      "E......#",
      "######.#",
      "#......#",
      "#.######",
      "#......T",
    ],
    slots: { trap: 2, monster: 1 },
    materialCount: 10,
    party: ["warrior", "archer"],
    tips: [
      "같은 재료 2개가 아닌, 서로 다른 재료 2개를 조합해 함정이나 몬스터를 만드세요.",
      "전사는 근·원거리 피해를 30% 덜 받지만, 궁수는 근접 피해에 약합니다.",
    ],
  },
  {
    stage: 2,
    name: "버려진 광산",
    description: "첫 갈림길과 페이크 룸이 등장한다. 미끼로 파티를 막다른 길로 유인해 보자.",
    width: 9,
    height: 6,
    layout: [
      "#########",
      "E.......#",
      "#.####.##",
      "#.#ff#..#",
      "#...f##.#",
      "######..T",
    ],
    slots: { trap: 3, monster: 2 },
    materialCount: 12,
    party: ["warrior", "mage"],
    tips: ["마법사는 모든 피해를 2배로 받습니다. 후열을 노리는 매복·공중 유닛이 효과적입니다."],
  },
  {
    stage: 3,
    name: "고블린 굴",
    description: "두 갈래 길이 다시 합쳐지는 순환 구조. 합류 지점을 노려라.",
    width: 9,
    height: 7,
    layout: [
      "#########",
      "E...#...#",
      "#.#.#.#.#",
      "#.#...#.#",
      "#.#####.#",
      "#.......#",
      "#######.T",
    ],
    slots: { trap: 3, monster: 2 },
    materialCount: 14,
    party: ["warrior", "archer", "mage"],
  },
  {
    stage: 4,
    name: "거미줄 회랑",
    description: "도적이 처음 침입한다. 도적은 앞 1칸의 함정을 감지해 해제하니 배치 순서를 고민하자.",
    width: 10,
    height: 7,
    layout: [
      "##########",
      "E....#fff#",
      "####.#fff#",
      "#.......f#",
      "#.########",
      "#........T",
      "##########",
    ],
    slots: { trap: 4, monster: 2 },
    materialCount: 16,
    party: ["rogue", "warrior", "archer"],
    tips: ["도적은 ★1 함정을 1.5초, ★2 함정을 3초 만에 해제합니다. 전설 함정은 해제할 수 없습니다."],
  },
  {
    stage: 5,
    name: "침수된 예배당",
    description: "성직자가 합류한 4인 파티. 좌우 두 갈래 회랑 가운데에 가짜 보물고가 숨어 있다.",
    width: 10,
    height: 8,
    layout: [
      "##########",
      "E........#",
      "#.######.#",
      "#.#ffff#.#",
      "#.#ff....#",
      "#.######.#",
      "#........#",
      "########T#",
    ],
    slots: { trap: 4, monster: 3 },
    materialCount: 18,
    party: ["warrior", "archer", "mage", "cleric"],
    tips: ["성직자는 최대 7회까지만 회복할 수 있습니다. 지구전으로 마나를 소모시키세요."],
  },
  {
    stage: 6,
    name: "망자의 납골당",
    description: "성기사 등장. 언데드는 성기사에게 2배(성직자 생존 시 2.4배) 피해를 받는다.",
    width: 11,
    height: 8,
    layout: [
      "###########",
      "E...#.....#",
      "###.#.###.#",
      "#...#.#ff.#",
      "#.###.#ff##",
      "#.....#####",
      "#.#########",
      "#.........T",
    ],
    slots: { trap: 5, monster: 3 },
    materialCount: 19,
    party: ["paladin", "rogue", "archer", "cleric"],
    tips: ["성기사 상대로는 비언데드 몬스터나 [강화] 모듈을 활용하세요."],
  },
  {
    stage: 7,
    name: "쌍둥이 탑 지하",
    description: "좌우 두 개의 페이크 룸과 길고 짧은 두 경로. 5인 파티가 길을 나눠 고민한다.",
    width: 11,
    height: 8,
    layout: [
      "###########",
      "E.........#",
      "#.###.###.#",
      "#.#ff.#ff.#",
      "#.#######.#",
      "#.......#.#",
      "#.#####.#.#",
      "#.....#...T",
    ],
    slots: { trap: 5, monster: 4 },
    materialCount: 21,
    party: ["warrior", "paladin", "rogue", "mage", "cleric"],
  },
  {
    stage: 8,
    name: "미궁의 보물고",
    description: "패스파인더 첫 등장. 미끼와 페이크 룸을 무시하고 최단 경로로 돌파해 온다.",
    width: 12,
    height: 8,
    layout: [
      "############",
      "E..#......f#",
      "#..#.####.f#",
      "#..#.#..#.##",
      "#....#..#..#",
      "####.#..##.#",
      "#ff..#.....#",
      "#ff#####T###",
    ],
    slots: { trap: 6, monster: 4 },
    materialCount: 22,
    party: ["warrior", "rogue", "pathfinder", "archer", "mage"],
    tips: ["패스파인더는 미끼에 걸리지 않습니다. 최단 경로 위에 핵심 함정을 두세요."],
  },
  {
    stage: 9,
    name: "뒤틀린 지하 수로",
    description: "끝없이 꺾이는 수로와 막다른 가짜 방. 6인 풀파티가 침입한다.",
    width: 12,
    height: 9,
    layout: [
      "############",
      "E...#......#",
      "###.#.####.#",
      "#...#.#ff#.#",
      "#.###.#ff#.#",
      "#.#...##.#.#",
      "#.#.####.#.#",
      "#........#.#",
      "##########.T",
    ],
    slots: { trap: 6, monster: 5 },
    materialCount: 24,
    party: ["warrior", "rogue", "pathfinder", "archer", "mage", "cleric"],
  },
  {
    stage: 10,
    name: "마왕성 심층부",
    description: "최종 단계. 코어 바로 옆에 가짜 방이 있고, 모든 직업이 조합된 정예 파티가 온다.",
    width: 13,
    height: 9,
    layout: [
      "#############",
      "E.....#.....#",
      "#.###.#.###.#",
      "#.#ff.#...#.#",
      "#.#ff##.#.#.#",
      "#.#####.#...#",
      "#.......#.###",
      "#.#####.#..f#",
      "#ff####..T.f#",
    ],
    slots: { trap: 7, monster: 5 },
    materialCount: 26,
    party: ["paladin", "warrior", "rogue", "pathfinder", "mage", "cleric"],
    tips: ["전설 유닛은 도적이 해제할 수 없습니다. 각 직업의 카운터 전설을 준비하세요."],
  },
];

export const STAGE_COUNT = STAGES.length;

export function getStage(stage: number): StageDef | undefined {
  return STAGES.find((s) => s.stage === stage);
}

/** 좌표의 타일. 맵 밖은 벽으로 취급 */
export function getTile(stage: StageDef, x: number, y: number): TileChar {
  if (y < 0 || y >= stage.height || x < 0 || x >= stage.width) return "#";
  return stage.layout[y][x] as TileChar;
}

export function findTile(stage: StageDef, tile: TileChar): { x: number; y: number } | null {
  for (let y = 0; y < stage.height; y++) {
    const x = stage.layout[y].indexOf(tile);
    if (x !== -1) return { x, y };
  }
  return null;
}

/** 통행 가능한 타일 여부 (페이크 룸 포함) */
export function isWalkable(tile: TileChar): boolean {
  return tile !== "#";
}
