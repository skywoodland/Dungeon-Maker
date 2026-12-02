/**
 * 스낵 아케이드 포털 게임 목록
 * 새 게임은 이 배열에 항목 1개 + src/app/games/<id>/page.tsx + src/games/<id>/ 폴더를 추가하면 된다.
 */

export type GameStatus = "playable" | "coming-soon";

export interface GameMeta {
  id: string;
  title: string;
  subtitle: string;
  genre: string;
  href: string;
  status: GameStatus;
  /** 카드 썸네일용 이모지 */
  emoji: string;
}

export const GAME_REGISTRY: GameMeta[] = [
  {
    id: "dungeon-defense",
    title: "던전 제작자 디펜스",
    subtitle: "재료를 조합해 함정과 몬스터를 만들고, 침입하는 모험가 파티를 막아라!",
    genre: "조합 · 디펜스",
    href: "/games/dungeon-defense",
    status: "playable",
    emoji: "🏰",
  },
  {
    id: "coming-soon-1",
    title: "Coming Soon",
    subtitle: "새로운 스낵 게임이 준비 중입니다.",
    genre: "???",
    href: "#",
    status: "coming-soon",
    emoji: "🎲",
  },
  {
    id: "coming-soon-2",
    title: "Coming Soon",
    subtitle: "새로운 스낵 게임이 준비 중입니다.",
    genre: "???",
    href: "#",
    status: "coming-soon",
    emoji: "🕹️",
  },
];

export function getGameMeta(id: string): GameMeta | undefined {
  return GAME_REGISTRY.find((g) => g.id === id);
}
