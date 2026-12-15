/**
 * 스프라이트 그리기 입구 (12-15 PIXEL-10: 도트로 전면 교체).
 * 예전 벡터 실루엣 · 고퀄 벡터(spritesHQ) · AI 그림(public/sprites)은 모두 지우고 pixelSprites 의 코드 도트만 쓴다.
 *
 * - 원점 = 개체 중심, 크기 r (반지름). 정면(아래) 기준 치비, 좌우 방향은 flip.
 * - 함정은 위에서 본 판, 터렛 머리는 aim 각도(16방향)로 돌린다.
 */
import { drawPixelSprite, type PixelOpts } from "./pixelSprites";

type C = CanvasRenderingContext2D;

/** 스프라이트 이름 — 몬스터 · 군주 · 함정 · 모험가 정의의 sprite 필드 */
export type SpriteId = string;

export interface SpriteOpts extends PixelOpts {
  t: number;
  /** 왼쪽을 바라봄 (좌우 반전) */
  flip?: boolean;
  /** 터렛 조준 각도 (라디안, 월드 기준) */
  aim?: number;
  /** 이 스프라이트가 그려지는 회전 (함정 판 회전) — aim 보정용 */
  baseRotation?: number;
  /** 매복(은신) 상태 */
  hidden?: boolean;
  /** 움직임 없는 기본 자세 */
  still?: boolean;
}

/** 모르는 이름: 작은 도트 물음표 (데이터 오타를 바로 알아보게) */
function unknown(ctx: C, r: number) {
  const s = r / 6;
  ctx.fillStyle = "#f2c14e";
  for (const [x, y] of [[-1, -3], [0, -3], [1, -2], [0, -1], [0, 1]]) ctx.fillRect(x * s * 2, y * s * 2, s * 2, s * 2);
}

export function drawSprite(ctx: C, id: SpriteId, r: number, o: SpriteOpts) {
  if (!drawPixelSprite(ctx, id, r, o)) unknown(ctx, r);
}

/** 번쩍임(flash) · 덮는 색(tint) · 외형 색(recolor)까지 */
export function drawSpriteLit(ctx: C, id: SpriteId, r: number, o: SpriteOpts, flash = 0, tint?: string, recolor?: string) {
  if (!drawPixelSprite(ctx, id, r, o, flash, tint, recolor)) unknown(ctx, r);
}
