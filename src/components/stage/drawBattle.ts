/**
 * BATTLE Canvas 렌더러 — DEPLOY 와 같은 카메라·지형 캐시를 공유한다 (심리스 전환)
 *
 * 레이어: 지형 → 장판 → 바닥 함정 → 터렛 → 지상 유닛/모험가 → 공중 그림자 → 공중 유닛 → HP 바·상태 아이콘 → 이펙트
 *
 * 손맛 연출
 * - 데미지 플로팅 텍스트: 일반 흰색 / 치명 노랑 / 출혈 빨강 / 독 초록 / 회복 연두 (팝 스케일 + 상승)
 * - 투사체 궤적(화살·마법구·화염구·독·성광), 폭발, 화염 부채꼴, 독 장판 기포, 레이저, 벼락, 압착 벽 돌출, 가시 솟구침
 * - 피격 0.08초 화이트 플래시(실루엣), 보스 스킬 시 미세 화면 흔들림
 */

import { specOf, type PlaceableRef, type PlaceableSpec } from "@/engine/placement";
import { HIT_FLASH_SEC, shakeOffset, type BattleFx, type BattleState, type BattleTrap, type BattleUnit } from "@/engine/battleEngine";
import { SKILLS, TORNADO_SEC } from "@/data/skills";
import type { AdventurerId, StatusEffectId, Vec2 } from "@/types/game";

import { drawBackdrop, drawEntity, drawShadow, flashSilhouette, line, roundRect, type Camera, type TerrainCache } from "./drawStage";
import { drawSprite } from "./sprites";

const AIR_LIFT = 16;
/** 유닛 표시 배율 (SPEC_V3 §13 — 판정 반경은 그대로) */
const UNIT_VIS = 1.25;
const visOf = (u: BattleUnit) => (u.kind === "TURRET" ? 1 : UNIT_VIS);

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

/** 결정적 난수 (이펙트 파편 배치용) */
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function drawBattle(ctx: CanvasRenderingContext2D, cam: Camera, s: BattleState, cache: { terrain: TerrainCache | null }) {
  const t = s.time;
  drawBackdrop(ctx, cam, s.map, t, cache, shakeOffset(s));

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

  drawGimmickFloor(ctx, s, t);
  for (const z of s.zones) drawZone(ctx, z, t);
  drawLordRally(ctx, s, t);

  // 바닥 함정 (발동 전)
  for (const tr of s.traps) {
    if (!tr.alive) continue;
    drawEntity(ctx, specFor(tr.ref), { position: tr.pos, rotation: tr.rotation, mode: tr.mode, spanEnd: tr.spanEnd }, { t });
    drawTrapState(ctx, tr, t);
  }

  const ground: BattleUnit[] = [];
  const air: BattleUnit[] = [];
  for (const u of s.units) {
    if (u.kind === "TURRET") continue;
    (u.air ? air : ground).push(u);
  }
  for (const u of s.units) if (u.kind === "TURRET") drawUnit(ctx, u, t);
  ground.sort((a, b) => a.pos.y - b.pos.y);
  for (const u of ground) drawUnit(ctx, u, t);
  for (const u of air) drawAirShadow(ctx, u);
  air.sort((a, b) => a.pos.y - b.pos.y);
  for (const u of air) drawUnit(ctx, u, t);
  for (const u of s.units) drawBars(ctx, u);

  drawSkills(ctx, s, t);
  drawGimmickStrikes(ctx, s, t);
  drawLighting(ctx, s);
  drawBattleFx(ctx, s.fx, t);
}

/* ------------------------------------------------------------------ */
/* 기믹 · 군주 · 조명                                                     */
/* ------------------------------------------------------------------ */

function drawGimmickFloor(ctx: CanvasRenderingContext2D, s: BattleState, t: number) {
  const g = s.gimmick;
  if (!g) return;
  ctx.save();
  if (g.well) {
    const { pos, r } = g.well;
    const k = 0.5 + 0.5 * Math.sin(t * 2.4);
    const grad = ctx.createRadialGradient(pos.x, pos.y, 2, pos.x, pos.y, r);
    grad.addColorStop(0, `rgba(103,232,249,${0.32 + 0.12 * k})`);
    grad.addColorStop(1, "rgba(34,211,238,0.04)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.setLineDash([5, 4]);
    ctx.lineDashOffset = -t * 12;
    ctx.strokeStyle = "rgba(165,243,252,0.85)";
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = "900 7px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(207,250,254,0.9)";
    ctx.fillText("마력 샘", pos.x, pos.y - r - 3);
  }
  for (const v of g.vents) {
    const k = 0.5 + 0.5 * Math.sin(t * 3 + v.x);
    const grad = ctx.createRadialGradient(v.x, v.y, 1, v.x, v.y, 22);
    grad.addColorStop(0, `rgba(253,186,116,${0.7 + 0.3 * k})`);
    grad.addColorStop(0.5, "rgba(234,88,12,0.35)");
    grad.addColorStop(1, "rgba(124,45,18,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(v.x, v.y, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(251,146,60,0.9)";
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      line(ctx, v, { x: v.x + Math.cos(a) * 10, y: v.y + Math.sin(a) * 5 });
    }
  }
  ctx.restore();
}

function drawGimmickStrikes(ctx: CanvasRenderingContext2D, s: BattleState, t: number) {
  const g = s.gimmick;
  if (!g || !g.strikes.length) return;
  ctx.save();
  for (const st of g.strikes) {
    const span = Math.max(0.01, st.at - st.t0);
    const k = Math.min(1, Math.max(0, (t - st.t0) / span));
    const col = st.kind === "LAVA" ? "251,146,60" : "214,211,209";
    ctx.fillStyle = `rgba(${col},${0.12 + 0.22 * k})`;
    ctx.beginPath();
    ctx.arc(st.pos.x, st.pos.y, st.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(${st.kind === "LAVA" ? "254,215,170" : "248,113,113"},${0.6 + 0.4 * Math.sin(t * 18)})`;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(st.pos.x, st.pos.y, st.r * k, 0, Math.PI * 2);
    ctx.stroke();
    if (st.kind === "ROCK") {
      // 떨어지는 바위 그림자
      const y = st.pos.y - 120 * (1 - k);
      ctx.fillStyle = "#78716c";
      ctx.beginPath();
      ctx.arc(st.pos.x, y, 4 + 5 * k, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawLordRally(ctx: CanvasRenderingContext2D, s: BattleState, t: number) {
  const lord = s.lord;
  if (!lord) return;
  const u = lord.unitId !== null ? s.units.find((x) => x.id === lord.unitId && x.alive) : undefined;
  ctx.save();
  // 이동 경로
  if (u && lord.path.length) {
    ctx.setLineDash([3, 4]);
    ctx.lineDashOffset = -t * 20;
    ctx.strokeStyle = "rgba(250,204,21,0.6)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(u.pos.x, u.pos.y);
    for (const p of lord.path) ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // 집결 깃발
  const r = lord.rally;
  const far = !u || Math.hypot(u.pos.x - r.x, u.pos.y - r.y) > 14;
  if (far || lord.path.length) {
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, 6, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#a16207";
    ctx.lineWidth = 1.4;
    line(ctx, r, { x: r.x, y: r.y - 18 });
    const wave = Math.sin(t * 6) * 1.5;
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.moveTo(r.x, r.y - 18);
    ctx.quadraticCurveTo(r.x + 6, r.y - 17 + wave, r.x + 11, r.y - 15);
    ctx.lineTo(r.x, r.y - 11);
    ctx.closePath();
    ctx.fill();
  }
  // 부활 대기: 코어 앞 카운트다운
  if (!u && lord.respawnAt !== null) {
    const sp = lord.spawnPoint;
    ctx.font = "900 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#000";
    ctx.fillStyle = "#fde047";
    const txt = `부활 ${Math.max(0, Math.ceil(lord.respawnAt - s.time))}`;
    ctx.strokeText(txt, sp.x, sp.y - 6);
    ctx.fillText(txt, sp.x, sp.y - 6);
  }
  ctx.restore();
}

/** 군주 금색 발밑 링 + 이름표 */
function drawLordMark(ctx: CanvasRenderingContext2D, u: BattleUnit, t: number, under: boolean) {
  const r = u.radii.footprint * u.spriteScale * UNIT_VIS;
  const y0 = u.pos.y - (u.air ? AIR_LIFT : 0);
  ctx.save();
  if (under) {
    ctx.strokeStyle = `rgba(250,204,21,${0.75 + 0.25 * Math.sin(t * 4)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(u.pos.x, u.pos.y + r * 0.35, r * 0.95, r * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(250,204,21,0.14)";
    ctx.fill();
  } else {
    ctx.font = "900 7.5px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "rgba(0,0,0,0.9)";
    ctx.fillStyle = "#fde68a";
    const ty = y0 - r - 14;
    ctx.strokeText(`♛ ${u.name}`, u.pos.x, ty);
    ctx.fillText(`♛ ${u.name}`, u.pos.x, ty);
  }
  ctx.restore();
}

/** 비네트 + 어둠 기믹 조명 (군주 · 코어 주변만 밝다) */
let darkCanvas: HTMLCanvasElement | null = null;
function drawLighting(ctx: CanvasRenderingContext2D, s: BattleState) {
  const { width: W, height: H } = s.map;
  ctx.save();
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.62);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = vg;
  ctx.fillRect(-60, -60, W + 120, H + 120);
  ctx.restore();
  if (s.gimmick?.kind !== "DARK" || typeof document === "undefined") return;
  const scale = 0.5;
  if (!darkCanvas) darkCanvas = document.createElement("canvas");
  const cw = Math.ceil(W * scale);
  const ch = Math.ceil(H * scale);
  if (darkCanvas.width !== cw || darkCanvas.height !== ch) {
    darkCanvas.width = cw;
    darkCanvas.height = ch;
  }
  const d = darkCanvas.getContext("2d");
  if (!d) return;
  d.setTransform(1, 0, 0, 1, 0, 0);
  d.globalCompositeOperation = "source-over";
  d.clearRect(0, 0, cw, ch);
  d.fillStyle = "rgba(4,3,10,0.66)";
  d.fillRect(0, 0, cw, ch);
  d.globalCompositeOperation = "destination-out";
  const lights: { p: Vec2; r: number }[] = [{ p: s.map.corePoint, r: 110 }];
  const lordU = s.lord?.unitId != null ? s.units.find((u) => u.id === s.lord!.unitId && u.alive) : undefined;
  if (lordU) lights.push({ p: lordU.pos, r: 130 });
  for (const l of lights) {
    const x = l.p.x * scale;
    const y = l.p.y * scale;
    const r = l.r * scale;
    const g = d.createRadialGradient(x, y, r * 0.25, x, y, r);
    g.addColorStop(0, "rgba(0,0,0,1)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    d.fillStyle = g;
    d.beginPath();
    d.arc(x, y, r, 0, Math.PI * 2);
    d.fill();
  }
  ctx.drawImage(darkCanvas, 0, 0, W, H);
}

/** 매복 함정: 작동 대기 카운트다운 링 / 발동 지연 표시 / 함정 감지(!) */
function drawTrapState(ctx: CanvasRenderingContext2D, tr: BattleTrap, t: number) {
  ctx.save();
  if (tr.armedAt !== null && tr.delay > 0) {
    const k = Math.min(1, (t - tr.armedAt) / tr.delay);
    const r = Math.max(10, tr.aoe * 0.45);
    ctx.beginPath();
    ctx.arc(tr.pos.x, tr.pos.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(0,0,0,0.6)";
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tr.pos.x, tr.pos.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k));
    const blink = Math.sin(t * (10 + k * 20)) > 0;
    ctx.strokeStyle = blink ? "#fde047" : "#f97316";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.font = "900 8px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = "rgba(0,0,0,0.9)";
    const left = Math.max(0, tr.delay - (t - tr.armedAt)).toFixed(1);
    ctx.strokeText(left, tr.pos.x, tr.pos.y - r - 6);
    ctx.fillStyle = "#fef08a";
    ctx.fillText(left, tr.pos.x, tr.pos.y - r - 6);
  } else if (tr.ambush && tr.delay > 0) {
    ctx.font = "800 6.5px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.strokeText(`${tr.delay}s`, tr.pos.x + 9, tr.pos.y + 9);
    ctx.fillStyle = "#fcd34d";
    ctx.fillText(`${tr.delay}s`, tr.pos.x + 9, tr.pos.y + 9);
  }
  if (tr.spotted) {
    const y = tr.pos.y - 16 + Math.sin(t * 8) * 1.5;
    ctx.beginPath();
    ctx.arc(tr.pos.x, y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = "#dc2626";
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.font = "900 8px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#fff";
    ctx.fillText("!", tr.pos.x, y + 0.5);
  }
  ctx.restore();
}

/** 진행 중인 스킬 효과 (토네이도 회오리) */
function drawSkills(ctx: CanvasRenderingContext2D, s: BattleState, t: number) {
  for (const a of s.activeSkills) {
    if (a.id !== "tornado") continue;
    const k = Math.min(1, Math.max(0, (t - a.t0) / TORNADO_SEC));
    const R = SKILLS.tornado.radius;
    const alpha = k < 0.1 ? k / 0.1 : k > 0.85 ? (1 - k) / 0.15 : 1;
    ctx.save();
    ctx.translate(a.pos.x, a.pos.y);
    ctx.globalAlpha = Math.max(0, alpha);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, R);
    g.addColorStop(0, "rgba(226,232,240,0.35)");
    g.addColorStop(1, "rgba(148,163,184,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineCap = "round";
    for (let arm = 0; arm < 4; arm++) {
      ctx.beginPath();
      const base = t * 9 + (arm * Math.PI) / 2;
      for (let i = 0; i <= 24; i++) {
        const f = i / 24;
        const ang = base + f * 4.2;
        const rr = 6 + f * (R - 6);
        const x = Math.cos(ang) * rr;
        const y = Math.sin(ang) * rr * 0.75;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(241,245,249,0.55)";
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ */
/* 장판                                                                 */
/* ------------------------------------------------------------------ */

function drawZone(ctx: CanvasRenderingContext2D, z: BattleState["zones"][number], t: number) {
  const life = z.remaining / z.duration;
  const pulse = 0.5 + 0.5 * Math.sin(t * 8 + z.id);
  const fadeIn = Math.min(1, (z.duration - z.remaining) / 0.25);
  const r = z.radius * (0.7 + 0.3 * fadeIn);
  ctx.save();
  const g = ctx.createRadialGradient(z.pos.x, z.pos.y, 2, z.pos.x, z.pos.y, r);
  g.addColorStop(0, `rgba(${z.color},${0.38 * life + 0.12})`);
  g.addColorStop(0.7, `rgba(${z.color},${0.2 * life + 0.05})`);
  g.addColorStop(1, `rgba(${z.color},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(z.pos.x, z.pos.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(${z.color},${(0.35 + pulse * 0.3) * Math.min(1, life * 3)})`;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  ctx.lineDashOffset = -t * 10;
  ctx.stroke();
  ctx.setLineDash([]);
  // 독: 떠오르는 기포 / 화염: 일렁이는 불꽃
  const n = Math.round(6 + z.radius / 8);
  for (let i = 0; i < n; i++) {
    const a = hash(z.id * 13 + i) * Math.PI * 2;
    const d = Math.sqrt(hash(z.id * 7 + i * 3)) * r * 0.85;
    const x = z.pos.x + Math.cos(a) * d;
    const ph = (t * (0.9 + hash(i) * 0.8) + hash(i * 5 + z.id)) % 1;
    if (z.status === "POISON") {
      const y = z.pos.y + Math.sin(a) * d * 0.8 - ph * 9;
      ctx.globalAlpha = (1 - ph) * 0.8 * Math.min(1, life * 3);
      ctx.strokeStyle = "rgba(190,242,100,0.9)";
      ctx.fillStyle = "rgba(132,204,22,0.35)";
      ctx.beginPath();
      ctx.arc(x, y, 1.2 + ph * 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      const y = z.pos.y + Math.sin(a) * d * 0.8;
      const h = 4 + (1 - ph) * 6;
      ctx.globalAlpha = (1 - ph) * 0.85 * Math.min(1, life * 3);
      ctx.fillStyle = ph < 0.4 ? "#fde68a" : "#f97316";
      ctx.beginPath();
      ctx.moveTo(x - 2, y);
      ctx.quadraticCurveTo(x - 1.5, y - h * 0.6, x, y - h);
      ctx.quadraticCurveTo(x + 1.5, y - h * 0.6, x + 2, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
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

const flashK = (u: BattleUnit) => (u.hitFlash > 0 ? Math.min(1, u.hitFlash / HIT_FLASH_SEC) * 0.9 : 0);
/** 진행 방향이 왼쪽이면 좌우 반전 */
const facesLeft = (u: BattleUnit) => Math.cos(u.facing) < -0.25;

function drawUnit(ctx: CanvasRenderingContext2D, u: BattleUnit, t: number) {
  if (u.side === "ENEMY") {
    drawAdventurer(ctx, u, t);
    return;
  }
  const lift = leapLift(u);
  const spec = specFor(u.ref!);
  const hidden = u.state === "HIDDEN";
  const turret = u.kind === "TURRET";
  // 공격 시 살짝 전진하는 모션
  const lunge = u.attackAnim > 0 && u.radii.attack < 60 ? Math.sin((u.attackAnim / 0.18) * Math.PI) * 3 : 0;
  const pos = { x: u.pos.x + Math.cos(u.facing) * lunge, y: u.pos.y + Math.sin(u.facing) * lunge - lift };
  const mode = u.air ? "AIR" : hidden || (turret && u.mode === "WALL") ? "WALL" : "FLOOR";
  if (lift > 0) {
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(u.pos.x, u.pos.y, u.radii.footprint * 0.8, u.radii.footprint * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const lord = u.kind === "BOSS";
  if (lord) drawLordMark(ctx, u, t, true);
  const vis = visOf(u);
  ctx.save();
  if (vis !== 1) {
    ctx.translate(pos.x, pos.y);
    ctx.scale(vis, vis);
    ctx.translate(-pos.x, -pos.y);
  }
  drawEntity(ctx, spec, { position: pos, rotation: turret || hidden ? u.rotation : 0, mode }, {
    t,
    alpha: hidden ? 0.42 : u.kind === "SUMMON" ? 0.85 : 1,
    noShadow: true,
    flash: flashK(u),
    flip: !turret && facesLeft(u),
    aim: turret ? u.facing : undefined,
  });
  ctx.restore();
  if (lord) drawLordMark(ctx, u, t, false);
  // 불사 오라
  if (u.undyingUntil > t) {
    ctx.save();
    ctx.strokeStyle = `rgba(253,230,138,${0.6 + 0.4 * Math.sin(t * 14)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y - (u.air ? AIR_LIFT : 0), u.radii.footprint * u.spriteScale * vis + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawAdventurer(ctx: CanvasRenderingContext2D, u: BattleUnit, t: number) {
  const r = u.radii.footprint * u.spriteScale * UNIT_VIS;
  const id = u.defId as AdventurerId;
  const moving = u.pos.x !== u.prevPos.x || u.pos.y !== u.prevPos.y;
  const bob = moving ? Math.abs(Math.sin(t * 9 + u.id)) * -1.4 : 0;
  const lunge = u.attackAnim > 0 && u.radii.attack < 60 ? Math.sin((u.attackAnim / 0.18) * Math.PI) * 3 : 0;
  const x = u.pos.x + Math.cos(u.facing) * lunge;
  const y = u.pos.y + bob + Math.sin(u.facing) * lunge;
  ctx.save();
  // 그림자 + 적 진영 붉은 발밑 링
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(u.pos.x, u.pos.y + r * 0.6, r * 0.9, r * 0.38, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = u.isBoss ? "#fde047" : u.isHero ? "#fb923c" : "rgba(239,68,68,0.9)";
  ctx.lineWidth = u.isBoss || u.isHero ? 1.4 : 1;
  ctx.stroke();
  if (u.isBoss) {
    ctx.strokeStyle = `rgba(253,224,71,${0.35 + 0.25 * Math.sin(t * 5)})`;
    ctx.beginPath();
    ctx.ellipse(u.pos.x, u.pos.y + r * 0.6, r * 1.25, r * 0.55, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(x, y);
  const draw = (c: CanvasRenderingContext2D) => drawSprite(c, id, r, { t, flip: facesLeft(u) });
  draw(ctx);
  const fk = flashK(u);
  if (fk > 0) flashSilhouette(ctx, draw, r * 1.3, fk);

  if (u.isBoss) {
    // 층 보스 왕관
    ctx.fillStyle = "#fde047";
    ctx.strokeStyle = "#422006";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    const cy0 = -r - 3;
    ctx.moveTo(-5, cy0 + 3);
    ctx.lineTo(-5, cy0 - 2);
    ctx.lineTo(-2.5, cy0);
    ctx.lineTo(0, cy0 - 3.5);
    ctx.lineTo(2.5, cy0);
    ctx.lineTo(5, cy0 - 2);
    ctx.lineTo(5, cy0 + 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  if (u.shield > 0) {
    ctx.strokeStyle = `rgba(226,232,240,${0.65 + 0.25 * Math.sin(t * 6)})`;
    ctx.fillStyle = "rgba(186,230,253,0.12)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.translate(-x, -y);

  // 제어 상태이상 시각화
  if (u.statuses.some((s) => s.id === "STUN")) {
    for (let i = 0; i < 3; i++) {
      const a = t * 6 + (i * Math.PI * 2) / 3;
      star(ctx, x + Math.cos(a) * r * 0.9, y - r - 3 + Math.sin(a) * 2, 2, "#fde047");
    }
  }
  if (u.statuses.some((s) => s.id === "FEAR")) {
    ctx.fillStyle = "#c4b5fd";
    ctx.font = "900 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("!", x + r, y - r);
  }
  if (u.statuses.some((s) => s.id === "ROOT")) {
    ctx.strokeStyle = "#65a30d";
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(u.pos.x + Math.cos(a) * r * 0.5, u.pos.y + r * 0.6);
      ctx.quadraticCurveTo(u.pos.x + Math.cos(a) * r * 1.3, u.pos.y + r * 0.2, u.pos.x + Math.cos(a) * r * 0.9, u.pos.y - r * 0.2 + Math.sin(a) * 3);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* HP 바 + 상태이상 미니 아이콘                                            */
/* ------------------------------------------------------------------ */

const STATUS_ORDER: StatusEffectId[] = ["STUN", "ROOT", "FEAR", "BLEED", "POISON", "BURN", "SLOW"];

/** 3.6px 크기 상태이상 아이콘 (중심 x,y) */
function statusIcon(ctx: CanvasRenderingContext2D, id: StatusEffectId, x: number, y: number) {
  const r = 2.3;
  ctx.save();
  // 바탕
  ctx.fillStyle = "rgba(0,0,0,0.75)";
  ctx.beginPath();
  ctx.arc(x, y, r + 0.7, 0, Math.PI * 2);
  ctx.fill();
  switch (id) {
    case "BLEED": // 핏방울
      ctx.fillStyle = "#ef4444";
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.quadraticCurveTo(x + r, y + 0.2, x, y + r);
      ctx.quadraticCurveTo(x - r, y + 0.2, x, y - r);
      ctx.fill();
      break;
    case "POISON": // 독 기포
      ctx.fillStyle = "#22c55e";
      ctx.beginPath();
      ctx.arc(x - 0.5, y + 0.4, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + 0.9, y - 0.9, r * 0.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "BURN": // 불꽃
      ctx.fillStyle = "#fb923c";
      ctx.beginPath();
      ctx.moveTo(x - r * 0.8, y + r * 0.8);
      ctx.quadraticCurveTo(x - r, y - r * 0.2, x, y - r * 1.1);
      ctx.quadraticCurveTo(x + r, y - r * 0.2, x + r * 0.8, y + r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(x, y + 0.4, r * 0.35, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "SLOW": // 아래 화살표
      ctx.fillStyle = "#60a5fa";
      ctx.beginPath();
      ctx.moveTo(x - r, y - r * 0.2);
      ctx.lineTo(x + r, y - r * 0.2);
      ctx.lineTo(x, y + r);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(x - 0.45, y - r, 0.9, r * 0.9);
      break;
    case "STUN":
      ctx.restore();
      star(ctx, x, y, r * 1.1, "#fde047");
      return;
    case "ROOT": // 덩굴
      ctx.strokeStyle = "#84cc16";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x - r, y + r * 0.6);
      ctx.quadraticCurveTo(x, y - r * 1.2, x + r, y + r * 0.6);
      ctx.moveTo(x - r * 0.4, y + r * 0.9);
      ctx.quadraticCurveTo(x + r * 0.2, y - r * 0.2, x + r * 0.5, y - r * 0.6);
      ctx.stroke();
      break;
    case "FEAR":
      ctx.fillStyle = "#c4b5fd";
      ctx.fillRect(x - 0.45, y - r, 0.9, r * 1.2);
      ctx.fillRect(x - 0.45, y + r * 0.5, 0.9, 0.8);
      break;
  }
  ctx.restore();
}

function drawBars(ctx: CanvasRenderingContext2D, u: BattleUnit) {
  if (u.state === "HIDDEN") return;
  const isTurret = u.kind === "TURRET";
  const hasStatus = u.statuses.length > 0;
  // 아군 유닛은 피해를 입었거나 상태이상이 있을 때만, 모험가·터렛은 항상 표시
  if (u.side === "ALLY" && !isTurret && u.kind !== "BOSS" && u.hp >= u.maxHp && u.shield <= 0 && !hasStatus) return;
  const r = u.radii.footprint * u.spriteScale * visOf(u);
  const w = Math.max(14, Math.min(40, r * 2));
  const x = u.pos.x - w / 2;
  const y = u.pos.y - leapLift(u) - (u.air ? AIR_LIFT : 0) - r - (u.isBoss ? 11 : 6);
  const ratio = Math.max(0, u.hp / u.maxHp);
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,0.78)";
  roundRect(ctx, x - 1, y - 1, w + 2, 4, 1.5);
  ctx.fill();
  const col = u.side === "ENEMY" ? (u.isBoss ? "#f43f5e" : "#ef4444") : isTurret ? "#fb923c" : u.kind === "BOSS" ? "#facc15" : "#4ade80";
  const g = ctx.createLinearGradient(0, y, 0, y + 2);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.35, col);
  g.addColorStop(1, col);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w * ratio, 2);
  if (u.shield > 0) {
    ctx.fillStyle = "rgba(226,232,240,0.95)";
    ctx.fillRect(x, y - 1.5, Math.min(w, (w * u.shield) / u.maxHp), 1.2);
  }
  // 상태이상 미니 아이콘 (HP 바 위)
  if (hasStatus) {
    const list = STATUS_ORDER.map((id) => u.statuses.find((st) => st.id === id)).filter(Boolean) as BattleUnit["statuses"];
    let ix = x + 2;
    for (const st of list.slice(0, 5)) {
      statusIcon(ctx, st.id, ix, y - 4.8);
      if (st.stacks > 1) {
        ctx.font = "900 4.2px system-ui, sans-serif";
        ctx.lineWidth = 1;
        ctx.strokeStyle = "#000";
        ctx.fillStyle = "#fff";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.strokeText(`${st.stacks}`, ix + 1.9, y - 2.8);
        ctx.fillText(`${st.stacks}`, ix + 1.9, y - 2.8);
      }
      ix += 6.4;
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 이펙트                                                               */
/* ------------------------------------------------------------------ */

const lerp = (a: Vec2, b: Vec2, k: number): Vec2 => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const easeOut = (k: number) => 1 - (1 - k) * (1 - k);

function drawBattleFx(ctx: CanvasRenderingContext2D, fx: BattleFx[], t: number) {
  // 텍스트는 항상 맨 위
  for (const f of fx) if (f.kind !== "TEXT" && f.kind !== "DMG") drawOneFx(ctx, f, t);
  for (const f of fx) if (f.kind === "TEXT") drawOneFx(ctx, f, t);
  // 피해 숫자 — 치명타는 맨 위
  for (const f of fx) if (f.kind === "DMG" && !f.crit) drawOneFx(ctx, f, t);
  for (const f of fx) if (f.kind === "DMG" && f.crit) drawOneFx(ctx, f, t);
}

function drawOneFx(ctx: CanvasRenderingContext2D, f: BattleFx, t: number) {
  const k = (t - f.t0) / f.life;
  if (k < 0 || k > 1) return;
  const a = 1 - k;
  ctx.save();
  switch (f.kind) {
    case "TEXT": {
      // 팝: 0.12초 동안 커졌다가 살짝 줄며 위로 떠오른다
      const pop = k < 0.15 ? 0.5 + (k / 0.15) * 0.75 : 1.25 - Math.min(0.25, (k - 0.15) * 1.2);
      const size = (f.big ? 11.5 : f.small ? 7 : 8.5) * pop;
      ctx.font = `900 ${size}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.globalAlpha = Math.min(1, a * 2);
      const y = f.pos.y - 4 - easeOut(k) * (f.big ? 18 : 13);
      ctx.lineWidth = f.big ? 2.8 : 2.2;
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(0,0,0,0.9)";
      ctx.strokeText(f.text, f.pos.x, y);
      ctx.fillStyle = f.color;
      if (f.big) {
        ctx.shadowColor = f.color;
        ctx.shadowBlur = 6;
      }
      ctx.fillText(f.text, f.pos.x, y);
      break;
    }
    case "DMG":
      drawDamage(ctx, f, k);
      break;
    case "WARN": {
      // 메테오 낙하 예고: 점점 조여드는 원 + 채움
      ctx.beginPath();
      ctx.arc(f.pos.x, f.pos.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${f.color},${0.12 + 0.22 * k})`;
      ctx.fill();
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = `rgba(${f.color},0.95)`;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(f.pos.x, f.pos.y, f.r * (1 - k), 0, Math.PI * 2);
      ctx.lineWidth = 2.4;
      ctx.stroke();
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
      // 도약 궤적 등: 진행 위치의 짧은 꼬리
      const p = Math.min(1, k * 1.8);
      const head = lerp(f.from, f.to, p);
      const tail = lerp(f.from, f.to, Math.max(0, p - 0.35));
      ctx.lineCap = "round";
      ctx.strokeStyle = `rgba(${f.color},${0.95 * Math.min(1, a * 2)})`;
      ctx.lineWidth = f.width;
      line(ctx, tail, head);
      break;
    }
    case "PROJ":
      drawProjectile(ctx, f, k);
      break;
    case "BEAM": {
      // 레이저: 외곽 글로우 + 흰 코어 + 떨림
      const jitter = 0.75 + 0.25 * Math.sin(t * 80);
      ctx.lineCap = "round";
      ctx.strokeStyle = `rgba(${f.color},${0.25 * a})`;
      ctx.lineWidth = f.width * 2.6 * jitter;
      line(ctx, f.from, f.to);
      ctx.strokeStyle = `rgba(${f.color},${0.6 * a})`;
      ctx.lineWidth = f.width * 1.2 * jitter;
      line(ctx, f.from, f.to);
      ctx.strokeStyle = `rgba(255,255,255,${0.95 * a})`;
      ctx.lineWidth = Math.max(1.4, f.width * 0.35);
      line(ctx, f.from, f.to);
      // 발사구 / 끝점 섬광
      for (const p of [f.from, f.to]) {
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, f.width * 1.6);
        g.addColorStop(0, `rgba(255,255,255,${0.9 * a})`);
        g.addColorStop(1, `rgba(${f.color},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, f.width * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "CONE": {
      // 화염/브레스 부채꼴 + 일렁이는 불씨
      const reach = f.len * (0.45 + 0.55 * Math.min(1, k * 3));
      ctx.beginPath();
      ctx.moveTo(f.pos.x, f.pos.y);
      ctx.arc(f.pos.x, f.pos.y, reach, f.angle - f.half, f.angle + f.half);
      ctx.closePath();
      const g = ctx.createRadialGradient(f.pos.x, f.pos.y, 2, f.pos.x, f.pos.y, reach);
      g.addColorStop(0, `rgba(255,255,220,${0.6 * a})`);
      g.addColorStop(0.5, `rgba(${f.color},${0.45 * a})`);
      g.addColorStop(1, `rgba(${f.color},${0.08 * a})`);
      ctx.fillStyle = g;
      ctx.fill();
      for (let i = 0; i < 9; i++) {
        const ang = f.angle + (hash(i * 3 + f.t0 * 10) - 0.5) * 2 * f.half;
        const d = reach * (0.3 + 0.7 * ((hash(i + f.t0) + k * 1.4) % 1));
        const px = f.pos.x + Math.cos(ang) * d;
        const py = f.pos.y + Math.sin(ang) * d;
        ctx.fillStyle = `rgba(${i % 2 ? "253,230,138" : f.color},${0.8 * a})`;
        ctx.beginPath();
        ctx.arc(px, py, 1 + hash(i * 9) * 2.2 * a, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case "SLASH": {
      ctx.strokeStyle = `rgba(${f.color},${a})`;
      ctx.lineWidth = 2.2 * a + 0.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(f.pos.x, f.pos.y, f.r, f.angle - 1.1 + k * 0.6, f.angle + 0.2 + k * 0.6);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${0.8 * a})`;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(f.pos.x, f.pos.y, f.r - 1.2, f.angle - 0.8 + k * 0.6, f.angle + 0.1 + k * 0.6);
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
    case "BLAST":
      drawBlast(ctx, f, k);
      break;
    case "LIGHTNING":
      drawLightning(ctx, f, k, t);
      break;
    case "CRUSH":
      drawCrush(ctx, f, k);
      break;
    case "SPIKES":
      drawSpikes(ctx, f, k);
      break;
  }
  ctx.restore();
}

function drawProjectile(ctx: CanvasRenderingContext2D, f: Extract<BattleFx, { kind: "PROJ" }>, k: number) {
  const p = Math.min(1, k);
  const ang = Math.atan2(f.to.y - f.from.y, f.to.x - f.from.x);
  // 투사체는 살짝 포물선 (화살·화염구)
  const lob = f.style === "ARROW" || f.style === "FIRE" ? Math.min(10, Math.hypot(f.to.x - f.from.x, f.to.y - f.from.y) * 0.08) : 0;
  const at = (q: number): Vec2 => {
    const b = lerp(f.from, f.to, q);
    return { x: b.x, y: b.y - Math.sin(q * Math.PI) * lob };
  };
  const head = at(p);
  ctx.lineCap = "round";
  switch (f.style) {
    case "ARROW": {
      const back = at(Math.max(0, p - 0.12));
      const dir = Math.atan2(head.y - back.y, head.x - back.x) || ang;
      // 잔상
      ctx.strokeStyle = `rgba(${f.color},0.35)`;
      ctx.lineWidth = 1;
      line(ctx, at(Math.max(0, p - 0.35)), head);
      ctx.translate(head.x, head.y);
      ctx.rotate(dir);
      ctx.strokeStyle = "#a16207";
      ctx.lineWidth = 1.2;
      line(ctx, { x: -7, y: 0 }, { x: 0, y: 0 });
      ctx.fillStyle = "#e5e7eb";
      ctx.beginPath();
      ctx.moveTo(2.5, 0);
      ctx.lineTo(-1, -1.8);
      ctx.lineTo(-1, 1.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = `rgb(${f.color})`;
      ctx.fillRect(-8, -1.4, 2, 2.8);
      break;
    }
    case "FIRE": {
      for (let i = 5; i >= 1; i--) {
        const q = at(Math.max(0, p - i * 0.05));
        ctx.fillStyle = `rgba(${i > 3 ? "120,113,108" : "249,115,22"},${0.12 * (6 - i)})`;
        ctx.beginPath();
        ctx.arc(q.x, q.y, f.width * (0.5 + i * 0.18), 0, Math.PI * 2);
        ctx.fill();
      }
      const g = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, f.width * 1.8);
      g.addColorStop(0, "#fffbeb");
      g.addColorStop(0.4, "#fbbf24");
      g.addColorStop(1, "rgba(234,88,12,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(head.x, head.y, f.width * 1.8, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case "POISON": {
      for (let i = 4; i >= 1; i--) {
        const q = at(Math.max(0, p - i * 0.06));
        ctx.fillStyle = `rgba(${f.color},${0.15 * (5 - i)})`;
        ctx.beginPath();
        ctx.arc(q.x, q.y + i * 0.6, f.width * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = `rgb(${f.color})`;
      ctx.strokeStyle = "rgba(26,46,5,0.9)";
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.arc(head.x, head.y, f.width * 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case "HOLY": {
      ctx.strokeStyle = `rgba(${f.color},0.5)`;
      ctx.lineWidth = f.width;
      line(ctx, at(Math.max(0, p - 0.3)), head);
      star(ctx, head.x, head.y, f.width * 1.6, "#fefce8");
      break;
    }
    default: {
      // ORB: 빛나는 마법구 + 잔광
      for (let i = 4; i >= 1; i--) {
        const q = at(Math.max(0, p - i * 0.06));
        ctx.fillStyle = `rgba(${f.color},${0.14 * (5 - i)})`;
        ctx.beginPath();
        ctx.arc(q.x, q.y, f.width * (1 - i * 0.12), 0, Math.PI * 2);
        ctx.fill();
      }
      const g = ctx.createRadialGradient(head.x, head.y, 0, head.x, head.y, f.width * 1.6);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.45, `rgba(${f.color},0.95)`);
      g.addColorStop(1, `rgba(${f.color},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(head.x, head.y, f.width * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBlast(ctx: CanvasRenderingContext2D, f: Extract<BattleFx, { kind: "BLAST" }>, k: number) {
  const { x, y } = f.pos;
  const a = 1 - k;
  // 섬광 코어
  if (k < 0.35) {
    const fk = 1 - k / 0.35;
    const g = ctx.createRadialGradient(x, y, 0, x, y, f.r * (0.4 + 0.5 * (1 - fk)));
    g.addColorStop(0, `rgba(255,255,240,${0.95 * fk})`);
    g.addColorStop(0.5, `rgba(${f.color},${0.7 * fk})`);
    g.addColorStop(1, `rgba(${f.color},0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, f.r * (0.4 + 0.5 * (1 - fk)), 0, Math.PI * 2);
    ctx.fill();
  }
  // 충격파 링
  const rr = f.r * (0.3 + 0.75 * easeOut(k));
  ctx.strokeStyle = `rgba(${f.color},${0.85 * a})`;
  ctx.lineWidth = 2.6 * a + 0.4;
  ctx.beginPath();
  ctx.arc(x, y, rr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = `rgba(${f.color},${0.16 * a})`;
  ctx.fill();
  // 파편 / 불티
  const n = 10;
  ctx.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + hash(f.seed * 17 + i) * 0.6;
    const sp = 0.55 + hash(f.seed * 3 + i * 7) * 0.6;
    const d0 = f.r * sp * easeOut(k);
    const d1 = d0 + 3 + 4 * a;
    ctx.strokeStyle = i % 3 === 0 ? `rgba(255,255,255,${a})` : `rgba(${f.color},${a})`;
    ctx.lineWidth = 1.3 * a + 0.3;
    line(ctx, { x: x + Math.cos(ang) * d0, y: y + Math.sin(ang) * d0 }, { x: x + Math.cos(ang) * d1, y: y + Math.sin(ang) * d1 });
  }
  // 연기
  if (k > 0.3) {
    const sk = (k - 0.3) / 0.7;
    for (let i = 0; i < 4; i++) {
      const ang = hash(f.seed + i * 11) * Math.PI * 2;
      const d = f.r * 0.4 * sk;
      ctx.fillStyle = `rgba(60,55,52,${0.3 * (1 - sk)})`;
      ctx.beginPath();
      ctx.arc(x + Math.cos(ang) * d, y + Math.sin(ang) * d - sk * 6, f.r * (0.18 + 0.2 * sk), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawLightning(ctx: CanvasRenderingContext2D, f: Extract<BattleFx, { kind: "LIGHTNING" }>, k: number, t: number) {
  const a = 1 - k;
  // 지그재그 경로 (몇 프레임마다 모양이 바뀌며 번쩍인다)
  const flick = Math.floor(t * 30);
  const segs = 7;
  const pts: Vec2[] = [f.from];
  const dx = f.to.x - f.from.x;
  const dy = f.to.y - f.from.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (let i = 1; i < segs; i++) {
    const q = i / segs;
    const off = (hash(f.seed * 31 + i + flick * 7) - 0.5) * 16 * (1 - Math.abs(q - 0.5));
    pts.push({ x: f.from.x + dx * q + nx * off, y: f.from.y + dy * q + ny * off });
  }
  pts.push(f.to);
  const vis = k < 0.15 || Math.sin(t * 90) > -0.4 ? 1 : 0.3;
  const path = () => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  };
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  path();
  ctx.strokeStyle = `rgba(${f.color},${0.35 * a * vis})`;
  ctx.lineWidth = 6;
  ctx.stroke();
  path();
  ctx.strokeStyle = `rgba(${f.color},${0.9 * a * vis})`;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  path();
  ctx.strokeStyle = `rgba(255,255,255,${a * vis})`;
  ctx.lineWidth = 1;
  ctx.stroke();
  // 곁가지
  const b = pts[3];
  ctx.strokeStyle = `rgba(${f.color},${0.7 * a * vis})`;
  ctx.lineWidth = 1;
  line(ctx, b, { x: b.x + nx * 12 + dx * 0.08, y: b.y + ny * 12 + dy * 0.08 });
  // 착탄 섬광
  const g = ctx.createRadialGradient(f.to.x, f.to.y, 0, f.to.x, f.to.y, 22);
  g.addColorStop(0, `rgba(255,255,255,${0.9 * a})`);
  g.addColorStop(1, `rgba(${f.color},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(f.to.x, f.to.y, 22, 0, Math.PI * 2);
  ctx.fill();
}

function drawCrush(ctx: CanvasRenderingContext2D, f: Extract<BattleFx, { kind: "CRUSH" }>, k: number) {
  // 0~0.2 돌출(빠르게) · 0.2~0.65 유지 · 0.65~1 수납
  const ext = k < 0.2 ? easeOut(k / 0.2) : k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35;
  const d = f.depth * ext;
  const hw = f.halfWidth;
  ctx.translate(f.base.x, f.base.y);
  ctx.rotate(f.angle);
  // 석판
  const g = ctx.createLinearGradient(0, 0, d, 0);
  g.addColorStop(0, "#44403c");
  g.addColorStop(1, "#a8a29e");
  ctx.fillStyle = g;
  ctx.strokeStyle = "#0c0a09";
  ctx.lineWidth = 1.2;
  ctx.fillRect(0, -hw, d, hw * 2);
  ctx.strokeRect(0, -hw, d, hw * 2);
  // 줄눈
  ctx.strokeStyle = "rgba(12,10,9,0.6)";
  ctx.lineWidth = 0.8;
  for (const yy of [-hw / 3, hw / 3]) line(ctx, { x: 0, y: yy }, { x: d, y: yy });
  // 앞면 이빨
  ctx.fillStyle = "#e7e5e4";
  const teeth = Math.max(3, Math.round((hw * 2) / 9));
  for (let i = 0; i < teeth; i++) {
    const y0 = -hw + ((i + 0.5) * hw * 2) / teeth;
    ctx.beginPath();
    ctx.moveTo(d, y0 - hw / teeth);
    ctx.lineTo(d + 4 * ext, y0);
    ctx.lineTo(d, y0 + hw / teeth);
    ctx.closePath();
    ctx.fill();
  }
  // 충돌 먼지
  if (k > 0.15 && k < 0.7) {
    const dk = (k - 0.15) / 0.55;
    for (let i = 0; i < 6; i++) {
      const yy = -hw + hash(i * 7) * hw * 2;
      ctx.fillStyle = `rgba(214,211,209,${0.5 * (1 - dk)})`;
      ctx.beginPath();
      ctx.arc(d + 3 + dk * (6 + hash(i) * 8), yy + (hash(i * 3) - 0.5) * dk * 10, 1.5 + dk * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawSpikes(ctx: CanvasRenderingContext2D, f: Extract<BattleFx, { kind: "SPIKES" }>, k: number) {
  const h = k < 0.15 ? easeOut(k / 0.15) : k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
  const n = 14;
  ctx.fillStyle = `rgba(68,64,60,${0.4 * (1 - k)})`;
  ctx.beginPath();
  ctx.arc(f.pos.x, f.pos.y, f.r * 0.85, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < n; i++) {
    const ang = hash(f.seed * 13 + i) * Math.PI * 2;
    const d = Math.sqrt(hash(f.seed * 5 + i * 3)) * f.r * 0.8;
    const x = f.pos.x + Math.cos(ang) * d;
    const y = f.pos.y + Math.sin(ang) * d * 0.8;
    const sh = (6 + hash(i) * 5) * h;
    const g = ctx.createLinearGradient(x, y - sh, x, y);
    g.addColorStop(0, "#fafaf9");
    g.addColorStop(1, "#57534e");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 2, y);
    ctx.lineTo(x, y - sh);
    ctx.lineTo(x + 2, y);
    ctx.closePath();
    ctx.fill();
    if (i % 3 === 0 && k < 0.5) {
      ctx.fillStyle = `rgba(239,68,68,${0.8 * (1 - k * 2)})`;
      ctx.beginPath();
      ctx.arc(x, y - sh * 0.8, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** 피해 숫자: 자릿수 색 · 크기 배율 · 치명타는 별 폭발 + CRITICAL */
function drawDamage(ctx: CanvasRenderingContext2D, f: Extract<BattleFx, { kind: "DMG" }>, k: number) {
  const a = 1 - k;
  const popDur = f.crit ? 0.18 : 0.12;
  const over = f.crit ? 0.7 : 0.4;
  const pop = k < popDur ? 0.4 + (k / popDur) * (0.6 + over) : 1 + over - Math.min(over, (k - popDur) * 3);
  const size = 8.5 * f.scale * pop;
  const y = f.pos.y - 6 - easeOut(k) * (f.crit ? 20 : 14);
  const x = f.pos.x;
  ctx.globalAlpha = Math.min(1, a * 2.2);
  if (f.crit) {
    // 별 모양 섬광
    const R = size * 1.25 * (k < 0.25 ? 0.6 + k * 1.6 : 1);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(k * 0.8);
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const rr = i % 2 === 0 ? R : R * 0.45;
      const ang = (i / 16) * Math.PI * 2;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(220,38,38,${0.75 * a})`;
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = `rgba(254,240,138,${0.9 * a})`;
    ctx.stroke();
    ctx.restore();
    ctx.font = `900 ${Math.max(5, size * 0.42)}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(0,0,0,0.9)";
    ctx.strokeText("CRITICAL", x, y - size * 0.95);
    ctx.fillStyle = "#fde047";
    ctx.fillText("CRITICAL", x, y - size * 0.95);
  }
  ctx.font = `900 ${size}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = f.crit ? 3.2 : 2.4;
  ctx.strokeStyle = "rgba(0,0,0,0.92)";
  ctx.strokeText(f.text, x, y);
  ctx.fillStyle = f.crit ? "#fef08a" : f.color;
  if (f.crit || f.scale > 1.3) {
    ctx.shadowColor = f.crit ? "#ef4444" : f.color;
    ctx.shadowBlur = f.crit ? 8 : 4;
  }
  ctx.fillText(f.text, x, y);
}
