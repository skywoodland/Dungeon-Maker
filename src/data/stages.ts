/**
 * 스테이지 생성기 — 일반 1~40 + 영웅 1~40
 * 기준 문서: docs/SPEC_V3.md §2, §4.3, §4.4.2, §5, §9
 *
 * - 웨이브 구성은 스테이지 번호 S 로 시드한 결정적 PRNG 로 생성한다 (같은 S → 항상 같은 구성).
 * - 영웅 난이도(내부 ADVANCED)는 일반과 같은 편성에 적 배율 x2.1 을 적용한다.
 */

import type {
  AdventurerId,
  AllyBossId,
  ChapterId,
  Difficulty,
  GimmickId,
  MapVariant,
  MonsterId,
  SaveData,
  SpawnGroup,
  StageDef,
  StageKey,
  StageMission,
  StoryCard,
  TrapId,
  WaveDef,
} from "../types/game";
import {
  ADVENTURERS,
  ADVENTURER_IDS,
  ALLY_BOSSES,
  ALLY_BOSS_IDS,
  BOSS_FLOOR_HP_MULTIPLIER,
  CHAPTER_ECONOMY,
  FIRST_WAVE_DELAY_SEC,
  FLOORS_PER_CHAPTER,
  MONSTER_IDS,
  MONSTERS,
  STAGES_PER_DIFFICULTY,
  TRAP_IDS,
  TRAPS,
  enemyMultiplier,
  shownSec,
} from "./balance";
import { mapForStage, variantOfFloor } from "./maps";
import { WAVE_TRAITS, traitFor } from "./waveTraits";

/* ------------------------------------------------------------------ */
/* 키 & 인덱스                                                          */
/* ------------------------------------------------------------------ */

export const DIFFICULTIES: Difficulty[] = ["NORMAL", "ADVANCED"];

export function stageKey(difficulty: Difficulty, index: number): StageKey {
  return `${difficulty}-${index}`;
}

export function parseStageKey(key: StageKey): { difficulty: Difficulty; index: number } {
  const dash = key.lastIndexOf("-");
  return { difficulty: key.slice(0, dash) as Difficulty, index: Number(key.slice(dash + 1)) };
}

export function chapterOf(index: number): ChapterId {
  return Math.ceil(index / FLOORS_PER_CHAPTER) as ChapterId;
}

export function floorOf(index: number): number {
  return ((index - 1) % FLOORS_PER_CHAPTER) + 1;
}

export function isBossFloor(index: number): boolean {
  return floorOf(index) === FLOORS_PER_CHAPTER;
}

/* ------------------------------------------------------------------ */
/* 기믹 (SPEC §2.6)                                                     */
/* ------------------------------------------------------------------ */

const W: GimmickId = "MANA_WELL";
const L: GimmickId = "LAVA";
const R: GimmickId = "ROCKFALL";
const D: GimmickId = "DARK";
const _ = undefined;

/** 챕터 x 층(1~8) 기믹 고정표 */
const GIMMICK_TABLE: Record<ChapterId, (GimmickId | undefined)[]> = {
  1: [_, W, _, L, _, R, W, _],
  2: [_, R, W, _, L, D, R, L],
  3: [_, W, D, R, _, L, D, R],
  4: [_, L, R, D, W, _, L, D],
  5: [_, D, L, W, R, D, R, L],
};

export function gimmickFor(index: number): GimmickId | undefined {
  return GIMMICK_TABLE[chapterOf(index)][floorOf(index) - 1];
}

export const GIMMICK_INFO: Record<GimmickId, { name: string; short: string; description: string }> = {
  MANA_WELL: { name: "마력 샘", short: "샘", description: "군주가 샘 안에 서 있으면 마력 재생 2배" },
  // 화면 표시 초 (전투 템포 반영, SPEC §4.1.3): 전투 시계 8초 · 10초
  LAVA: { name: "용암 분출구", short: "용암", description: `약 ${Math.round(shownSec(8))}초마다 분출구 2곳이 터진다 — 적·아군 모두 피해 + 화상` },
  ROCKFALL: { name: "낙석 지대", short: "낙석", description: `약 ${Math.round(shownSec(10))}초마다 모험가 1명 위치에 낙석 — 피해 + 기절 (아군도 맞는다)` },
  DARK: { name: "어둠", short: "어둠", description: "원거리 개체의 감지·사거리 -25% (아군·적 모두)" },
};

/* ------------------------------------------------------------------ */
/* 스테이지 임무 (SPEC §4.4.2)                                           */
/* ------------------------------------------------------------------ */

const MISSION_ROTATION = ["EARLY_CALLS", "SKILL_CASTS", "USE_UNIT", "TRAP_KILLS", "LORD_KILLS", "NO_TRAP"] as const;
const MISSION_UNITS: MonsterId[] = ["goblin", "mud-golem", "skeleton", "spider", "bat"];

export function missionFor(difficulty: Difficulty, index: number, totalEnemies: number): StageMission {
  const chapter = chapterOf(index);
  if (isBossFloor(index)) return { kind: "LORD_ALIVE" };
  // 1챕터 초반은 아직 배우지 않은 조작을 요구하지 않는다 (SPEC §2.4.3 단계별 기능 개방)
  if (difficulty === "NORMAL" && index === 1) return { kind: "USE_UNIT", id: "goblin", count: 3 };
  if (difficulty === "NORMAL" && index === 2) return { kind: "LORD_KILLS", count: Math.max(3, Math.round(totalEnemies * 0.12)) };
  const kind = MISSION_ROTATION[(index - 1 + (difficulty === "ADVANCED" ? 3 : 0)) % MISSION_ROTATION.length];
  switch (kind) {
    case "EARLY_CALLS":
      return { kind, count: 1 + Math.floor(chapter / 2) };
    case "SKILL_CASTS":
      return { kind, count: 2 + chapter };
    case "USE_UNIT":
      return { kind, id: MISSION_UNITS[index % MISSION_UNITS.length], count: 3 };
    case "TRAP_KILLS":
      return { kind, count: Math.max(3, Math.round(totalEnemies * 0.15)) };
    case "LORD_KILLS":
      return { kind, count: Math.max(3, Math.round(totalEnemies * 0.12)) };
    case "NO_TRAP":
      return { kind };
  }
}

export function missionText(m: StageMission): string {
  switch (m.kind) {
    case "LORD_ALIVE":
      return "군주가 쓰러지지 않고 클리어";
    case "EARLY_CALLS":
      return `웨이브 조기 호출 ${m.count}회`;
    case "SKILL_CASTS":
      return `군주 스킬 ${m.count}회 사용`;
    case "USE_UNIT":
      return `${MONSTERS[m.id].name} ${m.count}기 소환`;
    case "TRAP_KILLS":
      return `함정으로 ${m.count}명 처치`;
    case "LORD_KILLS":
      return `군주로 ${m.count}명 처치`;
    case "NO_TRAP":
      return "함정 없이 클리어";
  }
}

/* ------------------------------------------------------------------ */
/* 스토리 (SPEC §2.3)                                                   */
/* ------------------------------------------------------------------ */

/** 챕터 시작(X-1) 연출 카드 */
const CHAPTER_INTRO: Record<Difficulty, Record<ChapterId, StoryCard>> = {
  NORMAL: {
    1: {
      title: "제1장 · S자 동굴",
      lines: ["왕국의 선발대가 던전 외곽 동굴에 발을 들였다.", "구불구불한 굴길에서 첫 손님을 맞이하라."],
    },
    2: {
      title: "제2장 · 좁은 협곡",
      lines: [
        "외곽 동굴을 내주고 협곡 아래로 물러섰다.",
        "길은 좁고 길다. 놈들은 한 줄로 걸어 들어올 수밖에 없다.",
      ],
    },
    3: {
      title: "제3장 · Y자 갈림길",
      lines: [
        "협곡이 무너지자 토벌대는 두 갈래로 나뉘어 진격해 온다.",
        "두 길이 만나는 곳, 그곳이 우리의 매복지다.",
      ],
    },
    4: {
      title: "제4장 · 넓은 대전당",
      lines: [
        "심층의 대전당. 더 이상 좁은 길에 기댈 수 없다.",
        "넓은 홀 전체가 전장이다. 진형으로 맞서라.",
        "성녀가 이끄는 본대가 다가오고 있다.",
      ],
    },
    5: {
      title: "제5장 · 쌍둥이 통로",
      lines: [
        "코어로 이어지는 마지막 두 통로.",
        "여기까지 끌어들인 것은 후퇴가 아니라 계획이었다.",
        "모든 것을 걸고 심장을 지켜라.",
      ],
    },
  },
  ADVANCED: {
    1: {
      title: "영웅 제1장 · 재침공",
      lines: ["패배를 잊지 않은 왕국이 정예 토벌대를 다시 보냈다.", "외곽 동굴부터 다시 증명하라."],
    },
    2: {
      title: "영웅 제2장 · 피의 협곡",
      lines: ["정예 궁병대가 협곡 절벽을 장악했다.", "좁은 길목의 주인이 누구인지 일깨워 주어라."],
    },
    3: {
      title: "영웅 제3장 · 이중 진격",
      lines: ["두 입구로 동시에 정예가 쏟아진다.", "합류 지점을 내주면 끝이다."],
    },
    4: {
      title: "영웅 제4장 · 성전",
      lines: ["대전당에 성가가 울려 퍼진다.", "축복받은 토벌대를 그 노래째 묻어 버려라."],
    },
    5: {
      title: "영웅 제5장 · 최후의 심판",
      lines: ["왕국의 모든 전력이 코어를 노린다.", "이번에야말로 그들의 원정을 끝낸다."],
    },
  },
};

/** 보스전(X-8) 연출 카드 */
const BOSS_INTRO: Record<Difficulty, Record<ChapterId, StoryCard>> = {
  NORMAL: {
    1: {
      title: "보스전 · 은빛 방패 팔라딘",
      lines: ["선발대를 이끄는 팔라딘이 직접 나섰다.", "펜리르가 사슬을 끊고 깨어난다."],
    },
    2: {
      title: "보스전 · 협곡의 사냥꾼 레인저",
      lines: ["절벽 위에서 레인저의 화살이 비처럼 쏟아진다.", "키메라의 세 머리가 동시에 포효한다."],
    },
    3: {
      title: "보스전 · 대마법사의 진격",
      lines: [
        "두 갈래 길이 만나는 곳에 대마법사가 마법진을 펼친다.",
        "봉인된 고대 마도 병기가 다시 가동된다.",
      ],
    },
    4: {
      title: "보스전 · 빛의 성녀",
      lines: ["성녀의 기도가 쓰러진 모험가를 일으킨다.", "타락한 세계수가 대전당 바닥을 뚫고 뿌리를 뻗는다."],
    },
    5: {
      title: "최종전 · 4대 영웅 연합",
      lines: [
        "팔라딘, 레인저, 대마법사, 성녀 — 4대 영웅이 한자리에 모였다.",
        "던전의 심장에서 드래곤이 날개를 편다.",
        "이 싸움으로 모든 것이 끝난다.",
      ],
    },
  },
  ADVANCED: {
    1: {
      title: "영웅 보스전 · 강철 의지의 팔라딘",
      lines: ["한층 단단해진 팔라딘이 돌아왔다.", "펜리르의 송곳니도 더 날카로워졌다."],
    },
    2: {
      title: "영웅 보스전 · 백발백중 레인저",
      lines: ["레인저의 화살은 이제 빗나가지 않는다.", "키메라여, 협곡을 불태워라."],
    },
    3: {
      title: "영웅 보스전 · 금단의 대마법사",
      lines: ["금단의 주문을 손에 넣은 대마법사.", "마도 병기의 출력을 한계까지 끌어올려라."],
    },
    4: {
      title: "영웅 보스전 · 성흔의 성녀",
      lines: ["성흔을 새긴 성녀는 쓰러지지 않는다.", "세계수의 뿌리로 그 기도를 끊어라."],
    },
    5: {
      title: "영웅 최종전 · 전설이 된 영웅들",
      lines: ["전설로 불리는 4대 영웅이 최후의 원정에 나섰다.", "드래곤과 함께 그 전설을 끝내라."],
    },
  },
};

/** 1~7층 RESULT 상단 전황 보고 문구 풀 (전략적 후퇴 · 심층 유인) */
export const BATTLE_REPORT_POOL: Record<ChapterId, string[]> = {
  1: [
    "선발대 격퇴. 외곽 굴길이 무너져 한 구간 안쪽으로 재편성합니다.",
    "척후조 섬멸. 붕괴한 입구를 버리고 다음 굽이에 방어선을 칩니다.",
    "선봉 저지 성공. 동굴 천장이 내려앉아 심층으로 병력을 옮깁니다.",
    "침입 부대 후퇴. 노출된 외곽을 포기하고 안쪽 굴로 물러섭니다.",
    "1차 공세 분쇄. 무너진 갱도를 미끼 삼아 더 깊이 끌어들입니다.",
    "선발대 괴멸. 외곽 동굴이 버티지 못해 방어선을 한 층 내립니다.",
  ],
  2: [
    "협곡 입구 사수. 절벽이 붕괴해 하류 쪽으로 재편성합니다.",
    "선발 궁병대 격퇴. 무너진 길목을 내주고 더 좁은 곳에서 기다립니다.",
    "돌파 시도 저지. 협곡 상부가 막혀 아래 구간으로 이동합니다.",
    "척후조 섬멸. 낙석으로 길이 끊겨 심층 협곡에 진을 칩니다.",
    "선봉 격퇴. 무너진 다리를 뒤로하고 다음 길목을 봉쇄합니다.",
    "토벌대 1진 후퇴. 협곡 외벽이 갈라져 방어선을 아래로 옮깁니다.",
  ],
  3: [
    "양 갈래 동시 공세 격퇴. 갈림길 상부를 버리고 합류점으로 집결합니다.",
    "좌측 통로 사수. 우측 붕괴로 중앙 합류부에 재편성합니다.",
    "선발대 섬멸. 갈림길 천장이 무너져 더 깊은 분기점으로 물러섭니다.",
    "협공 저지 성공. 외곽 분기로를 봉쇄하고 심층으로 이동합니다.",
    "척후조 격퇴. 무너진 우회로를 미끼로 남기고 후퇴합니다.",
    "토벌대 분산 성공. 붕괴한 분기점을 버리고 다음 합류점을 지킵니다.",
  ],
  4: [
    "전당 외곽 사수. 회랑이 무너져 대전당 안쪽으로 재편성합니다.",
    "선봉 기사단 격퇴. 기둥이 쓰러져 홀 심부로 진형을 옮깁니다.",
    "성기사 척후 섬멸. 외곽 회랑을 봉쇄하고 깊숙이 끌어들입니다.",
    "1차 돌격 분쇄. 무너진 정문을 내주고 내전으로 물러섭니다.",
    "선발대 후퇴. 대전당 외벽 붕괴로 방어선을 한 단 내립니다.",
    "본대 견제 성공. 붕괴한 측랑을 버리고 중앙 홀을 지킵니다.",
  ],
  5: [
    "좌우 통로 동시 사수. 외벽 붕괴로 코어 쪽으로 재편성합니다.",
    "선발 영웅대 격퇴. 무너진 통로를 버리고 최후 방어선에 집결합니다.",
    "쌍둥이 통로 저지 성공. 상부가 막혀 코어 직전 구간으로 이동합니다.",
    "연합군 선봉 섬멸. 붕괴한 통로를 미끼로 남기고 심장부로 물러섭니다.",
    "돌파 시도 분쇄. 남은 길은 하나 — 코어 앞에서 끝을 냅니다.",
    "토벌 연합 1진 후퇴. 통로가 무너져 심장부 방어에 전념합니다.",
  ],
};

export function storyCardFor(difficulty: Difficulty, index: number): StoryCard | undefined {
  const floor = floorOf(index);
  const chapter = chapterOf(index);
  if (floor === 1) return CHAPTER_INTRO[difficulty][chapter];
  if (floor === FLOORS_PER_CHAPTER) return BOSS_INTRO[difficulty][chapter];
  return undefined;
}

/** 1~7층 전황 보고 (결정적). 보스층은 undefined */
export function battleReportFor(index: number): string | undefined {
  const floor = floorOf(index);
  if (floor === FLOORS_PER_CHAPTER) return undefined;
  const pool = BATTLE_REPORT_POOL[chapterOf(index)];
  return pool[(floor - 1) % pool.length];
}

/** 무작위 전황 보고 (반복 클리어 시 다양성용) */
export function randomBattleReport(chapter: ChapterId, random: () => number = Math.random): string {
  const pool = BATTLE_REPORT_POOL[chapter];
  return pool[Math.floor(random() * pool.length) % pool.length];
}

/* ------------------------------------------------------------------ */
/* 웨이브 생성                                                          */
/* ------------------------------------------------------------------ */

/** 결정적 PRNG (mulberry32) */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BASIC_WEIGHTS: Record<"knight" | "archer" | "mage" | "healer", number> = {
  knight: 0.4,
  archer: 0.25,
  mage: 0.2,
  healer: 0.15,
};

const START_OFFSET: Record<AdventurerId, number> = {
  knight: 0,
  archer: 1.5,
  mage: 3,
  healer: 4,
  paladin: 2,
  ranger: 5,
  archmage: 6,
  saint: 7,
};

const SPAWN_INTERVAL: Record<AdventurerId, number> = {
  knight: 1.1,
  archer: 1.3,
  mage: 1.5,
  healer: 1.8,
  paladin: 2,
  ranger: 2,
  archmage: 2,
  saint: 2,
};

/** 층 구조별 직업 비율 — 1~3층 기사 위주 · 4~5층 원거리 증가 · 6~7층 힐러·마법사 증가 */
const VARIANT_WEIGHTS: Record<MapVariant, Record<keyof typeof BASIC_WEIGHTS, number>> = {
  A: { knight: 0.46, archer: 0.28, mage: 0.16, healer: 0.1 },
  B: { knight: 0.36, archer: 0.28, mage: 0.22, healer: 0.14 },
  C: { knight: 0.32, archer: 0.24, mage: 0.24, healer: 0.2 },
  BOSS: BASIC_WEIGHTS,
};

/**
 * 챕터별 웨이브 편성 튜닝 — scripts/simulateBalance.ts 로 검증
 *
 * - waves: 층 구조(A 1~3층 / B 4~5층 / C 6~7층 / BOSS 8층)별 웨이브 수 (SPEC §2.5: 5 / 6 / 7 / 6)
 * - density: 층 구조별 웨이브당 기본 인원 배율 (기본 인원 = 3 + S x 0.22 + 웨이브 순번 x 1.2)
 * - bossEscorts: 8층 마지막 웨이브에 합류하는 이전 챕터 영웅 호위 수 (데뷔 영웅 제외, 순환)
 */
export interface WaveTuning {
  waves: Record<MapVariant, number>;
  density: Record<MapVariant, number>;
  bossEscorts: number;
}

const V3_WAVES: Record<MapVariant, number> = { A: 5, B: 6, C: 7, BOSS: 6 };

export const WAVE_TUNING: Record<ChapterId, WaveTuning> = {
  1: { waves: V3_WAVES, density: { A: 1.1, B: 1.5, C: 1.5, BOSS: 1.5 }, bossEscorts: 0 },
  2: { waves: V3_WAVES, density: { A: 2.0, B: 2.0, C: 1.9, BOSS: 2.0 }, bossEscorts: 0 },
  3: { waves: V3_WAVES, density: { A: 2.0, B: 2.0, C: 1.9, BOSS: 2.0 }, bossEscorts: 1 },
  4: { waves: V3_WAVES, density: { A: 2.25, B: 2.1, C: 1.9, BOSS: 2.0 }, bossEscorts: 2 },
  5: { waves: V3_WAVES, density: { A: 0.85, B: 0.8, C: 0.75, BOSS: 0.6 }, bossEscorts: 0 },
};

export function waveCount(index: number): number {
  return WAVE_TUNING[chapterOf(index)].waves[variantOfFloor(floorOf(index))];
}

/** 웨이브 w(0부터)의 기본 직업 인원 */
export function waveSize(index: number, w: number): number {
  const density = WAVE_TUNING[chapterOf(index)].density[variantOfFloor(floorOf(index))];
  return Math.max(1, Math.round((3 + index * 0.22 + w * 1.2) * density));
}

/** 해당 스테이지의 일반 웨이브에 등장 가능한 기본 직업 */
function basicJobsAt(index: number): (keyof typeof BASIC_WEIGHTS)[] {
  return (Object.keys(BASIC_WEIGHTS) as (keyof typeof BASIC_WEIGHTS)[]).filter(
    (id) => ADVENTURERS[id].firstStage <= index,
  );
}

/** 해당 스테이지의 일반 웨이브에 합류 가능한 영웅 (챕터 보스 데뷔 이후) */
function heroesAt(index: number): AdventurerId[] {
  return ADVENTURER_IDS.filter((id) => ADVENTURERS[id].class === "HERO" && ADVENTURERS[id].firstStage <= index);
}

/** X-8 보스 개체: 1~4장은 해당 챕터 데뷔 영웅, 5장은 4대 영웅 연합 */
export function bossAdventurers(index: number): AdventurerId[] {
  if (!isBossFloor(index)) return [];
  const chapter = chapterOf(index);
  if (chapter === 5) return ADVENTURER_IDS.filter((id) => ADVENTURERS[id].class === "HERO");
  return ADVENTURER_IDS.filter((id) => ADVENTURERS[id].debutStage === index);
}

/** 가중치에 따라 total 을 정수 배분 (최대 잉여 방식 + 시드 지터) */
function distribute<T extends string>(total: number, weights: Record<T, number>, rng: () => number): Record<T, number> {
  const keys = Object.keys(weights) as T[];
  const sum = keys.reduce((s, k) => s + weights[k], 0);
  const raw = keys.map((k) => ({ k, v: (total * weights[k]) / sum + (rng() - 0.5) * 0.6 }));
  const result = Object.fromEntries(raw.map(({ k, v }) => [k, Math.max(0, Math.floor(v))])) as Record<T, number>;
  let remaining = total - keys.reduce((s, k) => s + result[k], 0);
  const order = [...raw].sort((a, b) => (b.v - Math.floor(b.v)) - (a.v - Math.floor(a.v)));
  for (let i = 0; remaining > 0; i = (i + 1) % order.length, remaining--) result[order[i].k] += 1;
  // 지터로 합이 넘친 경우 가장 많은 항목부터 회수
  while (remaining < 0) {
    const top = keys.reduce((a, b) => (result[b] > result[a] ? b : a));
    result[top] -= 1;
    remaining++;
  }
  return result;
}

export function generateWaves(index: number): WaveDef[] {
  const rng = createRng(index * 7919 + 17);
  const map = mapForStage(chapterOf(index), floorOf(index));
  const spawnIds = map.spawnPoints.map((s) => s.id);
  const total = waveCount(index);
  const jobs = basicJobsAt(index);
  const heroes = heroesAt(index);
  const floor = floorOf(index);
  const waves: WaveDef[] = [];

  for (let w = 0; w < total; w++) {
    const isLast = w === total - 1;
    const count = waveSize(index, w);
    const table = VARIANT_WEIGHTS[variantOfFloor(floor)];
    const weights = Object.fromEntries(jobs.map((j) => [j, table[j]])) as Record<(typeof jobs)[number], number>;
    const split = distribute(count, weights, rng);

    const groups: SpawnGroup[] = [];
    let g = 0;
    const push = (adventurerId: AdventurerId, n: number, isBoss: boolean) => {
      if (n <= 0) return;
      groups.push({
        adventurerId,
        count: n,
        spawnId: spawnIds[(g + w) % spawnIds.length],
        startOffsetSec: START_OFFSET[adventurerId],
        intervalSec: SPAWN_INTERVAL[adventurerId],
        isBoss,
      });
      g++;
    };

    // 다중 입구 맵은 그룹을 입구별로 나눠 양쪽에서 동시에 진입시킨다
    for (const job of jobs) {
      const n = split[job];
      if (spawnIds.length > 1 && n >= 2) {
        const half = Math.ceil(n / 2);
        push(job, half, false);
        push(job, n - half, false);
      } else {
        push(job, n, false);
      }
    }

    // 영웅 합류: 마지막 웨이브 1기, 6~7층 구조는 직전 웨이브에도 영웅 1기 추가
    if (heroes.length > 0 && !isBossFloor(index)) {
      if (isLast) push(heroes[(index + w) % heroes.length], 1, false);
      if (w === total - 2 && variantOfFloor(floor) === "C") {
        push(heroes[(index + w + 1) % heroes.length], 1, false);
      }
    }

    // 8층 보스 (+ 이전 챕터 영웅 호위)
    if (isLast && isBossFloor(index)) {
      const bosses = bossAdventurers(index);
      for (const boss of bosses) push(boss, 1, true);
      const escorts = heroes.filter((h) => !bosses.includes(h));
      const n = WAVE_TUNING[chapterOf(index)].bossEscorts;
      for (let i = 0; i < n && escorts.length > 0; i++) push(escorts[i % escorts.length], 1, false);
    }

    const trait = traitFor(index, w + 1);
    // 특성 직업은 그 웨이브에 반드시 1명 이상 있어야 한다
    if (trait && !groups.some((gr) => gr.adventurerId === trait.job)) push(trait.job, 1, false);
    waves.push({ index: w, delaySec: w === 0 ? FIRST_WAVE_DELAY_SEC : 0, groups, ...(trait ? { trait } : {}) });
  }
  return waves;
}

export interface WaveSummaryEntry {
  adventurerId: AdventurerId;
  count: number;
  isBoss: boolean;
}

/** 웨이브 구성 요약 — 입구별로 나뉜 그룹을 직업(+보스 여부) 단위로 합친다 (UI 예고용) */
export function waveSummary(wave: WaveDef): WaveSummaryEntry[] {
  const out: WaveSummaryEntry[] = [];
  for (const g of wave.groups) {
    const hit = out.find((e) => e.adventurerId === g.adventurerId && e.isBoss === g.isBoss);
    if (hit) hit.count += g.count;
    else out.push({ adventurerId: g.adventurerId, count: g.count, isBoss: g.isBoss });
  }
  // 보스 → 영웅 → 기본 직업 순
  const rank = (e: WaveSummaryEntry) => (e.isBoss ? 0 : ADVENTURERS[e.adventurerId].class === "HERO" ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b));
}

/* ------------------------------------------------------------------ */
/* 스테이지 정의                                                        */
/* ------------------------------------------------------------------ */

export function buildStage(difficulty: Difficulty, index: number): StageDef {
  if (!Number.isInteger(index) || index < 1 || index > STAGES_PER_DIFFICULTY) {
    throw new Error(`stage index out of range: ${index}`);
  }
  const chapter = chapterOf(index);
  const floor = floorOf(index);
  const boss = isBossFloor(index);
  const waves = generateWaves(index);
  const totalEnemies = waves.reduce((n, w) => n + w.groups.reduce((m, g) => m + g.count, 0), 0);
  const gimmick = gimmickFor(index);
  return {
    key: stageKey(difficulty, index),
    difficulty,
    chapter,
    floor,
    index,
    label: `${difficulty === "ADVANCED" ? "영웅 " : ""}${chapter}-${floor}`,
    mapId: mapForStage(chapter, floor).id,
    isBossStage: boss,
    enemyMultiplier: enemyMultiplier(index, difficulty),
    bossHpMultiplier: boss ? BOSS_FLOOR_HP_MULTIPLIER : 1,
    waves,
    economy: CHAPTER_ECONOMY[chapter],
    ...(gimmick ? { gimmick } : {}),
    mission: missionFor(difficulty, index, totalEnemies),
    storyCard: storyCardFor(difficulty, index),
    battleReport: battleReportFor(index),
  };
}

export const STAGES: Record<StageKey, StageDef> = Object.fromEntries(
  DIFFICULTIES.flatMap((d) =>
    Array.from({ length: STAGES_PER_DIFFICULTY }, (_, i) => {
      const s = buildStage(d, i + 1);
      return [s.key, s] as const;
    }),
  ),
) as Record<StageKey, StageDef>;

export function getStage(difficulty: Difficulty, index: number): StageDef {
  return STAGES[stageKey(difficulty, index)];
}

/* ------------------------------------------------------------------ */
/* 개방 / 해금 규칙 (SPEC §2.2, §6, §8)                                   */
/* ------------------------------------------------------------------ */

export function isStageCleared(save: Pick<SaveData, "stageRecords">, difficulty: Difficulty, index: number): boolean {
  return save.stageRecords[stageKey(difficulty, index)]?.cleared === true;
}

/**
 * - 일반 S: S=1 이거나 일반 S-1 클리어 (X-8 클리어 → 다음 챕터 X+1-1 개방)
 * - 영웅 S: 해당 챕터 일반 X-8 클리어 + (X-1 이거나 고급 S-1 클리어)
 */
export function isStageUnlocked(save: Pick<SaveData, "stageRecords">, difficulty: Difficulty, index: number): boolean {
  if (index < 1 || index > STAGES_PER_DIFFICULTY) return false;
  if (difficulty === "NORMAL") return index === 1 || isStageCleared(save, "NORMAL", index - 1);
  const chapterBoss = chapterOf(index) * FLOORS_PER_CHAPTER;
  if (!isStageCleared(save, "NORMAL", chapterBoss)) return false;
  return floorOf(index) === 1 || isStageCleared(save, "ADVANCED", index - 1);
}

export interface ClearUnlocks {
  stages: StageKey[];
  traps: TrapId[];
  monsters: MonsterId[];
  lords: AllyBossId[];
}

/** 해당 스테이지 '최초' 클리어 시 새로 열리는 것 (RESULT 해금 알림용) */
export function unlocksOnFirstClear(difficulty: Difficulty, index: number): ClearUnlocks {
  const stages: StageKey[] = [];
  if (difficulty === "NORMAL") {
    if (index < STAGES_PER_DIFFICULTY) stages.push(stageKey("NORMAL", index + 1));
    if (isBossFloor(index)) stages.push(stageKey("ADVANCED", index - FLOORS_PER_CHAPTER + 1));
  } else if (!isBossFloor(index)) {
    stages.push(stageKey("ADVANCED", index + 1));
  }
  const traps =
    difficulty === "NORMAL"
      ? TRAP_IDS.filter((t) => {
          const u = TRAPS[t].unlock;
          return u.kind === "STAGE_REACHED" && u.stage === index + 1;
        })
      : [];
  const monsters = MONSTER_IDS.filter((m) => {
    const u = MONSTERS[m].unlock;
    return u.kind === "STAGE_CLEAR" && u.difficulty === difficulty && u.stage === index;
  });
  const lords = ALLY_BOSS_IDS.filter((l) => {
    const u = ALLY_BOSSES[l].unlock;
    return u.kind === "STAGE_CLEAR" && u.difficulty === difficulty && u.stage === index;
  });
  return { stages, traps, monsters, lords };
}

/** 함정 사용 가능 여부 (레벨 보유와 별개로 해금 조건만 판정) */
export function isTrapConditionMet(save: Pick<SaveData, "stageRecords">, trapId: TrapId): boolean {
  const u = TRAPS[trapId].unlock;
  if (u.kind === "INITIAL") return true;
  if (u.kind === "STAGE_REACHED") return isStageUnlocked(save, "NORMAL", u.stage);
  if (u.kind === "STAGE_CLEAR") return isStageCleared(save, u.difficulty, u.stage);
  return false;
}

/** 군주 해금 조건 충족 여부 */
export function isLordConditionMet(save: Pick<SaveData, "stageRecords">, id: AllyBossId): boolean {
  const u = ALLY_BOSSES[id].unlock;
  if (u.kind === "INITIAL") return true;
  if (u.kind === "STAGE_CLEAR") return isStageCleared(save, u.difficulty, u.stage);
  if (u.kind === "STAGE_REACHED") return isStageUnlocked(save, "NORMAL", u.stage);
  return false;
}

/** 몬스터 해금 조건 충족 여부 */
export function isMonsterConditionMet(save: Pick<SaveData, "stageRecords" | "unitLevels">, id: MonsterId): boolean {
  const u = MONSTERS[id].unlock;
  switch (u.kind) {
    case "INITIAL":
      return true;
    case "UNIT_LEVEL":
      return (save.unitLevels[u.unitId] ?? 0) >= u.level;
    case "STAGE_CLEAR":
      return isStageCleared(save, u.difficulty, u.stage);
    case "STAGE_REACHED":
      return isStageUnlocked(save, "NORMAL", u.stage);
  }
}

/* ------------------------------------------------------------------ */
/* 검증                                                                 */
/* ------------------------------------------------------------------ */

export function validateStages(): string[] {
  const errors: string[] = [];
  // 웨이브 특성: 챕터당 4개 (보스층 포함) · 스테이지당 최대 1개 · 1-1~1-2 없음
  for (let ch = 1; ch <= 5; ch++) {
    const list = WAVE_TRAITS.filter((e) => chapterOf(e.stage) === ch);
    if (list.length !== 4) errors.push(`chapter ${ch}: expected 4 wave traits, got ${list.length}`);
    if (!list.some((e) => isBossFloor(e.stage))) errors.push(`chapter ${ch}: boss floor has no wave trait`);
  }
  if (new Set(WAVE_TRAITS.map((e) => e.stage)).size !== WAVE_TRAITS.length) errors.push("wave traits: more than one per stage");
  if (WAVE_TRAITS.some((e) => e.stage <= 2)) errors.push("wave traits: 1-1~1-2 must not have traits");
  const keys = Object.keys(STAGES);
  if (keys.length !== STAGES_PER_DIFFICULTY * 2) errors.push(`expected 80 stages, got ${keys.length}`);
  for (const s of Object.values(STAGES)) {
    const ids = new Set(mapForStage(s.chapter, s.floor).spawnPoints.map((p) => p.id));
    for (const w of s.waves) {
      for (const g of w.groups) {
        if (!ids.has(g.spawnId)) errors.push(`${s.key}: unknown spawn ${g.spawnId}`);
        const adv = ADVENTURERS[g.adventurerId];
        if (!g.isBoss && adv.firstStage > s.index) errors.push(`${s.key}: ${adv.id} appears before stage ${adv.firstStage}`);
      }
    }
    const bosses = s.waves.flatMap((w) => w.groups.filter((g) => g.isBoss));
    if (s.isBossStage !== bosses.length > 0) errors.push(`${s.key}: boss flag mismatch`);
    if (s.isBossStage && s.mission.kind !== "LORD_ALIVE") errors.push(`${s.key}: boss mission must be LORD_ALIVE`);
    if (s.waves.length !== V3_WAVES[variantOfFloor(s.floor)]) errors.push(`${s.key}: wave count mismatch`);
    const needsCard = s.floor === 1 || s.floor === FLOORS_PER_CHAPTER;
    if (needsCard !== !!s.storyCard) errors.push(`${s.key}: story card mismatch`);
    if (s.storyCard && (s.storyCard.lines.length < 2 || s.storyCard.lines.length > 3)) {
      errors.push(`${s.key}: story card must be 2~3 lines`);
    }
    if ((s.floor < FLOORS_PER_CHAPTER) !== !!s.battleReport) errors.push(`${s.key}: battle report mismatch`);
    // 웨이브 특성: 해당 직업이 그 웨이브에 실제로 등장해야 한다
    for (const w of s.waves) {
      if (w.trait && !w.groups.some((g) => g.adventurerId === w.trait!.job)) errors.push(`${s.key}: trait job ${w.trait.job} missing in wave ${w.index + 1}`);
    }
  }
  return errors;
}
