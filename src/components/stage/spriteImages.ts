/**
 * 일러스트 스프라이트 (public/sprites/<id>.webp — 로컬 AI로 그린 그림, 오른쪽을 바라봄).
 * 그림이 아직 안 불러졌거나 없는 id 는 null → drawSprite 가 기존 벡터 그림으로 그린다.
 */
import { asset } from "@/lib/basePath";
import { preloadTerrainArt } from "../battle/terrainArt";

type C = CanvasRenderingContext2D;

export const IMG_SPRITES = [
  "mud-golem", "stone-golem", "iron-golem", "goblin", "hobgoblin", "troll", "skeleton", "skeleton-mage", "lich",
  "spider", "venom-spider", "giant-spider", "bat", "vampire-bat", "gargoyle", "dullahan", "vampire", "balrog", "fenrir",
  "chimera", "arcane-colossus", "corrupted-worldtree", "dragon",
  "recruit", "thief", "hunter", "treasure-cart", "shieldbearer", "griffin", "sapper", "berserker", "priest", "knight",
  "archer", "ranger", "mage", "archmage", "healer", "saint", "paladin",
  "boss-grom", "boss-sylva", "boss-orvin", "boss-elia", "boss-leon",
] as const;

const SET = new Set<string>(IMG_SPRITES);
const cache = new Map<string, HTMLImageElement>();

function load(id: string): HTMLImageElement | null {
  if (typeof Image === "undefined" || !SET.has(id)) return null;
  let im = cache.get(id);
  if (!im) {
    im = new Image();
    im.decoding = "async";
    im.src = asset(`/sprites/${id}.webp`);
    cache.set(id, im);
  }
  return im;
}

/** 브라우저에서 처음 불릴 때 전부 미리 받아 둔다 */
let preloaded = false;
export function preloadSpriteImages() {
  if (preloaded || typeof Image === "undefined") return;
  preloaded = true;
  for (const id of IMG_SPRITES) load(id);
  preloadTerrainArt();
}

export function spriteImage(id: string): HTMLImageElement | null {
  preloadSpriteImages();
  const im = load(id);
  return im && im.complete && im.naturalWidth ? im : null;
}

const AURA: Record<string, string> = {
  "boss-grom": "239,68,68", "boss-sylva": "74,222,128", "boss-orvin": "168,85,247", "boss-elia": "250,204,21", "boss-leon": "226,232,240",
};
/** 날아다니는 것은 살짝 더 높이 */
const FLY = new Set(["bat", "vampire-bat", "gargoyle", "griffin", "dragon", "balrog"]);

/** 그림 스프라이트의 발 위치 (단위 공간) */
export const SPRITE_FOOT = 0.95;

/** 둥실(비행) · 숨쉬기 움직임 — 캐시된 그림을 그릴 때 변환으로 따로 입힌다 */
export function spritePose(id: string, t: number): { bob: number; breathe: number } {
  const fly = FLY.has(id);
  return { bob: fly ? Math.sin(t * 5) * 0.07 : 0, breathe: fly ? 0 : Math.sin(t * 4) * 0.025 };
}

/** 보스 오라 (단위 공간) — 캐시된 그림 밑에 매 프레임 따로 그린다 */
export function drawSpriteAura(c: C, id: string, t: number) {
  const aura = AURA[id];
  if (!aura) return;
  const p = 0.85 + Math.sin(t * 3) * 0.08;
  const g = c.createRadialGradient(0, 0.1, 0.1, 0, 0.1, 1.25 * p);
  g.addColorStop(0, `rgba(${aura},0.55)`);
  g.addColorStop(1, `rgba(${aura},0)`);
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0.1, 1.25 * p, 0, Math.PI * 2);
  c.fill();
}

/** 단위 공간(반경 ≈ 1, 아래가 +y, 오른쪽을 봄)에 그림을 그린다. 발 ≈ +0.95. still = 오라·움직임 없이 (캐시용) */
export function drawSpriteImage(c: C, id: string, im: HTMLImageElement, t: number, still = false) {
  const aura = still ? undefined : AURA[id];
  if (aura) {
    const p = 0.85 + Math.sin(t * 3) * 0.08;
    const g = c.createRadialGradient(0, 0.1, 0.1, 0, 0.1, 1.25 * p);
    g.addColorStop(0, `rgba(${aura},0.55)`);
    g.addColorStop(1, `rgba(${aura},0)`);
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0.1, 1.25 * p, 0, Math.PI * 2);
    c.fill();
  }
  const { bob, breathe } = still ? { bob: 0, breathe: 0 } : spritePose(id, t);
  let h = 2.15;
  let w = (h * im.naturalWidth) / im.naturalHeight;
  if (w > 2.7) {
    h *= 2.7 / w;
    w = 2.7;
  }
  const foot = 0.95;
  // 발을 기준으로 숨쉬듯 살짝 늘었다 줄었다
  c.save();
  c.translate(0, foot + bob);
  c.scale(1 - breathe * 0.5, 1 + breathe);
  c.drawImage(im, -w / 2, -h, w, h);
  c.restore();
}
