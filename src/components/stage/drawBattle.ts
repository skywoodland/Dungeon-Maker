/**
 * BATTLE Canvas 렌더러 — DEPLOY 와 같은 카메라·지형 캐시를 공유한다 (심리스 전환)
 *
 * 레이어: 지형 → 장판 → 바닥 함정 → 터렛 → 지상 유닛/모험가 → 공중 그림자 → 공중 유닛 → HP 바 → 이펙트
 */

import { specOf, type PlaceableRef, type PlaceableSpec } from "@/engine/placement";
import type { BattleFx, BattleState, BattleUnit } from "@/engine/battleEngine";
import type { AdventurerId, StatusEffectId } from "@/types/game";

import { drawBackdrop, drawEntity, drawShadow, line, roundRect, type Camera, type TerrainCache } from "./drawStage";

const AIR_LIFT = 16;

const ADV_GLYPH: Record<AdventurerId, string> = {
  knight: "기",
  archer: "궁",
  mage: "마",
  healer: "힐",
  paladin: "팔",
  ranger: "레",
  archmage: "대",
  saint: "성",
};

const STATUS_DOT: Record<StatusEffectId, string> = {
  BLEED: "#ef4444",
  POISON: "#84cc16",
  BURN: "#f97316",
  SLOW: "#60a5fa",
  STUN: "#fde047",
  ROOT: "#a16207",
  FEAR: "#a78bfa",
};

const specCache = new Map<string, PlaceableSpec>();
function specFor(ref: PlaceableRef): PlaceableSpec {
  const k = `${ref.kind}:${ref.id}`;
  let s = specCache.get(k);
  if (!s) {
    s = specOf(ref);
    specCache.set(k, s);
  }
  return s;
}

export function drawBattle(ctx: CanvasRenderingContext2D, cam: Camera, s: BattleState, cache: { terrain: TerrainCache | null }) {
  const t = s.time;
  drawBackdrop(ctx, cam, s.map, t, cache);

  // 코어 피격 플래시
  const coreHit = t - s.coreHitAt;
  if (coreHit >= 0 && coreHit < 0.4) {
    ctx.save();
    ctx.fillStyle = `rgba(248,72,72,${0.45 * (1 - coreHit / 0.4)})`;
    ctx.beginPath();
    ctx.arc(s.map.corePoint.x, s.map.corePoint.y, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 장판
  for (const z of s.zones) {
    const life = z.remaining / z.duration;
    const pulse = 0.5 + 0.5 * Math.sin(t * 8 + z.id);
    ctx.save();
    const g = ctx.createRadialGradient(z.pos.x, z.pos.y, 2, z.pos.x, z.pos.y, z.radius);
    g.addColorStop(0, `rgba(${z.color},${0.35 * life + 0.1})`);
    g.addColorStop(1, `rgba(${z.color},${0.08 * life})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(z.pos.x, z.pos.y, z.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(${z.color},${0.4 + pulse * 0.3})`;
    ctx.setLineDash([3, 4]);
    ctx.lineDashOffset = -t * 10;
    ctx.stroke();
    ctx.restore();
  }

  // 바닥 함정 (발동 전)
  for (const tr of s.traps) {
    if (!tr.alive) continue;
    drawEntity(ctx, specFor(tr.ref), { position: tr.pos, rotation: tr.rotation, mode: tr.mode, spanEnd: tr.spanEnd }, { t });
  }

  const ground: BattleUnit[] = [];
  const air: BattleUnit[] = [];
  for (const u of s.units) {
    if (u.kind === "TURRET") continue;
    (u.air ? air : ground).push(u);
  }
  // 터렛
  for (const u of s.units) if (u.kind === "TURRET") drawUnit(ctx, u, t);
  // 지상 (y 정렬로 겹침 순서)
  ground.sort((a, b) => a.pos.y - b.pos.y);
  for (const u of ground) drawUnit(ctx, u, t);
  for (const u of air) drawAirShadow(ctx, u);
  air.sort((a, b) => a.pos.y - b.pos.y);
  for (const u of air) drawUnit(ctx, u, t);
  // HP 바 / 상태
  for (const u of s.units) drawBars(ctx, u);

  drawBattleFx(ctx, s.fx, t);
}

/* ------------------------------------------------------------------ */
/* 개체                                                                 */
/* ------------------------------------------------------------------ */

function leapLift(u: BattleUnit): number {
  if (!u.leap) return 0;
  const k = Math.min(1, u.leap.t / u.leap.dur);
  return Math.sin(k * Math.PI) * 18;
}

function drawAirShadow(ctx: CanvasRenderingContext2D, u: BattleUnit) {
  if (u.ref) drawShadow(ctx, specFor(u.ref), u.pos, 0.9);
  else {
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.beginPath();
    ctx.ellipse(u.pos.x, u.pos.y, u.radii.footprint * 0.9, u.radii.footprint * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawUnit(ctx: CanvasRenderingContext2D, u: BattleUnit, t: number) {
  const lift = leapLift(u);
  if (u.side === "ENEMY") {
    drawAdventurer(ctx, u, t);
    return;
  }
  const spec = specFor(u.ref!);
  const hidden = u.state === "HIDDEN";
  // 공격 시 살짝 전진하는 모션
  const lunge = u.attackAnim > 0 && u.radii.attack < 60 ? Math.sin((u.attackAnim / 0.18) * Math.PI) * 3 : 0;
  const pos = { x: u.pos.x + Math.cos(u.facing) * lunge, y: u.pos.y + Math.sin(u.facing) * lunge - lift };
  const mode = u.air ? "AIR" : hidden || (u.kind === "TURRET" && u.mode === "WALL") ? "WALL" : "FLOOR";
  if (lift > 0) {
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(u.pos.x, u.pos.y, u.radii.footprint * 0.8, u.radii.footprint * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  drawEntity(ctx, spec, { position: pos, rotation: u.kind === "TURRET" ? u.rotation : hidden ? u.rotation : 0, mode }, {
    t,
    alpha: hidden ? 0.42 : u.kind === "SUMMON" ? 0.85 : 1,
    noShadow: true,
  });
  // 터렛 조준 방향
  if (u.kind === "TURRET") {
    ctx.save();
    ctx.strokeStyle = "rgba(255,210,150,0.9)";
    ctx.lineWidth = 2;
    line(ctx, u.pos, { x: u.pos.x + Math.cos(u.facing) * (u.radii.footprint + 4), y: u.pos.y + Math.sin(u.facing) * (u.radii.footprint + 4) });
    ctx.restore();
  }
  // 불사 오라
  if (u.undyingUntil > t) {
    ctx.save();
    ctx.strokeStyle = `rgba(253,230,138,${0.6 + 0.4 * Math.sin(t * 14)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y - (u.air ? AIR_LIFT : 0), u.radii.footprint * u.spriteScale + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (u.hitFlash > 0) flash(ctx, { x: pos.x, y: pos.y - (u.air ? AIR_LIFT : 0) }, u.radii.footprint * u.spriteScale, u.hitFlash);
}

function drawAdventurer(ctx: CanvasRenderingContext2D, u: BattleUnit, t: number) {
  const r = u.radii.footprint * u.spriteScale;
  const id = u.defId as AdventurerId;
  const fear = u.statuses.some((x) => x.id === "FEAR");
  const bob = Math.sin(t * 9 + u.id) * 0.8;
  const lunge = u.attackAnim > 0 && u.radii.attack < 60 ? Math.sin((u.attackAnim / 0.18) * Math.PI) * 3 : 0;
  const x = u.pos.x + Math.cos(u.facing) * lunge;
  const y = u.pos.y + bob + Math.sin(u.facing) * lunge;
  ctx.save();
  // 그림자
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(u.pos.x, u.pos.y + r * 0.6, r * 0.9, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  // 몸통
  const base = u.isBoss ? "#dc2626" : u.isHero ? "#ea580c" : "#b91c1c";
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, u.isHero || u.isBoss ? "#fde68a" : "#fca5a5");
  g.addColorStop(1, base);
  ctx.fillStyle = g;
  ctx.strokeStyle = "#1c0a0a";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // 진행 방향 표식
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.arc(x + Math.cos(u.facing) * r * 0.75, y + Math.sin(u.facing) * r * 0.75, 1.6, 0, Math.PI * 2);
  ctx.fill();
  if (u.isHero || u.isBoss) {
    ctx.strokeStyle = u.isBoss ? "#fde047" : "#fdba74";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(x, y, r + 2.2, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (u.isBoss) {
    ctx.fillStyle = "#fde047";
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * 5 - 2.5, y - r - 1);
      ctx.lineTo(x + i * 5, y - r - 6 - (i === 0 ? 2 : 0));
      ctx.lineTo(x + i * 5 + 2.5, y - r - 1);
      ctx.fill();
    }
  }
  if (u.shield > 0) {
    ctx.strokeStyle = "rgba(226,232,240,0.85)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.arc(x, y, r + 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = "#1c0a0a";
  ctx.font = `900 ${Math.max(7, r * 0.95)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(ADV_GLYPH[id] ?? "?", x, y + 0.5);
  if (fear) {
    ctx.fillStyle = "#c4b5fd";
    ctx.font = "900 9px system-ui, sans-serif";
    ctx.fillText("!", x + r, y - r);
  }
  if (u.statuses.some((s) => s.id === "STUN")) {
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i * Math.PI * 2) / 3;
      ctx.fillStyle = "#fde047";
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.9, y - r - 2 + Math.sin(a) * 2, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (u.statuses.some((s) => s.id === "ROOT")) {
    ctx.strokeStyle = "#a16207";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      line(ctx, { x: u.pos.x + Math.cos(a) * r * 0.5, y: u.pos.y + r * 0.6 }, { x: u.pos.x + Math.cos(a) * r * 1.2, y: u.pos.y - r * 0.2 + Math.sin(a) * 3 });
    }
  }
  ctx.restore();
  if (u.hitFlash > 0) flash(ctx, { x, y }, r, u.hitFlash);
}

function flash(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, r: number, k: number) {
  ctx.save();
  ctx.fillStyle = `rgba(255,255,255,${Math.min(0.7, k * 5)})`;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBars(ctx: CanvasRenderingContext2D, u: BattleUnit) {
  if (u.state === "HIDDEN") return;
  const isTurret = u.kind === "TURRET";
  // 아군 유닛은 피해를 입었을 때만, 모험가·터렛은 항상 표시
  if (u.side === "ALLY" && !isTurret && u.hp >= u.maxHp && u.shield <= 0) return;
  const r = u.radii.footprint * u.spriteScale;
  const w = Math.max(14, Math.min(40, r * 2));
  const x = u.pos.x - w / 2;
  const y = u.pos.y - leapLift(u) - (u.air ? AIR_LIFT : 0) - r - (u.isBoss ? 11 : 6);
  const ratio = Math.max(0, u.hp / u.maxHp);
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.75)";
  roundRect(ctx, x - 1, y - 1, w + 2, 4, 1.5);
  ctx.fill();
  ctx.fillStyle = u.side === "ENEMY" ? (u.isBoss ? "#f43f5e" : "#ef4444") : isTurret ? "#fb923c" : u.kind === "BOSS" ? "#facc15" : "#4ade80";
  ctx.fillRect(x, y, w * ratio, 2);
  if (u.shield > 0) {
    ctx.fillStyle = "rgba(226,232,240,0.9)";
    ctx.fillRect(x, y - 1.5, Math.min(w, (w * u.shield) / u.maxHp), 1.2);
  }
  // 상태이상 점
  let i = 0;
  for (const st of u.statuses) {
    ctx.fillStyle = STATUS_DOT[st.id];
    for (let k = 0; k < Math.min(st.stacks, 3); k++) {
      ctx.beginPath();
      ctx.arc(x + 1.5 + i * 3.6, y + 4.6, 1.3, 0, Math.PI * 2);
      ctx.fill();
      i++;
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 이펙트                                                               */
/* ------------------------------------------------------------------ */

function drawBattleFx(ctx: CanvasRenderingContext2D, fx: BattleFx[], t: number) {
  for (const f of fx) {
    const k = (t - f.t0) / f.life;
    if (k < 0 || k > 1) continue;
    const a = 1 - k;
    ctx.save();
    switch (f.kind) {
      case "TEXT": {
        ctx.font = `900 ${f.big ? 11 : 8.5}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.globalAlpha = Math.min(1, a * 1.6);
        const y = f.pos.y - 4 - k * 14;
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = "rgba(0,0,0,0.85)";
        ctx.strokeText(f.text, f.pos.x, y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.pos.x, y);
        break;
      }
      case "RING": {
        const r = f.r * (0.55 + 0.45 * Math.min(1, k * 2.2));
        ctx.beginPath();
        ctx.arc(f.pos.x, f.pos.y, r, 0, Math.PI * 2);
        if (f.fill) {
          ctx.fillStyle = `rgba(${f.color},${0.28 * a})`;
          ctx.fill();
        }
        ctx.strokeStyle = `rgba(${f.color},${0.9 * a})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        break;
      }
      case "BOLT": {
        // 투사체: 진행 위치의 짧은 꼬리
        const p = Math.min(1, k * 1.8);
        const hx = f.from.x + (f.to.x - f.from.x) * p;
        const hy = f.from.y + (f.to.y - f.from.y) * p;
        const tp = Math.max(0, p - 0.35);
        const tx = f.from.x + (f.to.x - f.from.x) * tp;
        const ty = f.from.y + (f.to.y - f.from.y) * tp;
        ctx.lineCap = "round";
        ctx.strokeStyle = `rgba(${f.color},${0.95 * Math.min(1, a * 2)})`;
        ctx.lineWidth = f.width;
        line(ctx, { x: tx, y: ty }, { x: hx, y: hy });
        break;
      }
      case "BEAM": {
        ctx.lineCap = "round";
        ctx.strokeStyle = `rgba(${f.color},${0.35 * a})`;
        ctx.lineWidth = f.width * 2 * (0.6 + 0.4 * a);
        line(ctx, f.from, f.to);
        ctx.strokeStyle = `rgba(255,255,255,${0.9 * a})`;
        ctx.lineWidth = Math.max(1.5, f.width * 0.35);
        line(ctx, f.from, f.to);
        break;
      }
      case "CONE": {
        ctx.beginPath();
        ctx.moveTo(f.pos.x, f.pos.y);
        ctx.arc(f.pos.x, f.pos.y, f.len * (0.5 + 0.5 * Math.min(1, k * 3)), f.angle - f.half, f.angle + f.half);
        ctx.closePath();
        const g = ctx.createRadialGradient(f.pos.x, f.pos.y, 2, f.pos.x, f.pos.y, f.len);
        g.addColorStop(0, `rgba(255,255,220,${0.55 * a})`);
        g.addColorStop(1, `rgba(${f.color},${0.4 * a})`);
        ctx.fillStyle = g;
        ctx.fill();
        break;
      }
      case "SLASH": {
        ctx.strokeStyle = `rgba(${f.color},${a})`;
        ctx.lineWidth = 1.8;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(f.pos.x, f.pos.y, f.r, f.angle - 1.1 + k * 0.6, f.angle + 0.2 + k * 0.6);
        ctx.stroke();
        break;
      }
      case "POLY": {
        ctx.beginPath();
        f.points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
        ctx.fillStyle = `rgba(${f.color},${0.45 * a})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(${f.color},${a})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        break;
      }
    }
    ctx.restore();
  }
}
