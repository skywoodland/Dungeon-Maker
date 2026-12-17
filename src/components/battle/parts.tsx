"use client";

/**
 * 전투 화면 DOM 부품 (SPEC_V4 §4) — 원형 메뉴 · 군주 패널 · 웨이브 미리보기 · 일시정지 · 결과
 */

import { ArrowDownToLine, ChevronsUp, Flame, Footprints, HeartPulse, Lock, Megaphone, Play, RotateCcw, Settings, ShieldPlus, Skull, Sprout, Star, Swords, Timer, X, Zap, type LucideIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";

import { ENEMIES, FEATURE_TEXT, LORDS, MONSTERS, SKILLS, TRAPS } from "@/data/balance";
import { enemyTags, topDamage, type DamageRow } from "@/data/describe";
import { waveSummary } from "@/data/stages";
import { BOONS, type BoonPick } from "@/data/boons";
import type { StageResult } from "@/store/useGameStore";
import type { Branch, CardRef, StageDef, Tier, WaveDef } from "@/types/game";

import { GameIcon } from "../ui/GameIcons";
import { GameButton, Ribbon, cx, fmt } from "../ui/GameUI";
import { SpriteToken } from "../ui/SpriteToken";
import { stageLabelS } from "../ui/labels";

/** 길게 누르기 (모바일 툴팁) — 짧게 누르면 onClick, 0.6초 이상 누르면 onLong (클릭은 무시) */
export function usePress(onClick: () => void, onLong?: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fired = useRef(false);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  return {
    onPointerDown: () => {
      fired.current = false;
      if (!onLong) return;
      clear();
      timer.current = setTimeout(() => {
        fired.current = true;
        onLong();
      }, 600);
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e: { preventDefault: () => void }) => {
      e.preventDefault();
      if (onLong && !fired.current) {
        fired.current = true;
        onLong();
      }
    },
    onClick: () => {
      clear();
      if (fired.current) {
        fired.current = false;
        return;
      }
      onClick();
    },
  };
}

const SKILL_ICON: Record<string, LucideIcon> = {
  roar: Megaphone,
  pounce: Footprints,
  meteor: Flame,
  "chain-lightning": Zap,
  "mana-barrier": ShieldPlus,
  entangle: Sprout,
  "life-spring": HeartPulse,
  "terror-roar": Skull,
};

export function cardSprite(c: CardRef): string {
  return c.kind === "MONSTER" ? MONSTERS[c.id].sprites[0] : c.id;
}

/* ------------------------------------------------------------------ */
/* 원형 메뉴                                                            */
/* ------------------------------------------------------------------ */

export const RING_R = 56;

export function ringSlot(i: number, n: number): { x: number; y: number } {
  const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
  return { x: Math.cos(a) * RING_R, y: Math.sin(a) * RING_R };
}

export function RingButton({
  x,
  y,
  onClick,
  children,
  label,
  disabled,
  active,
  tone = "stone",
  size = 46,
}: {
  x: number;
  y: number;
  onClick: () => void;
  children: ReactNode;
  label?: ReactNode;
  disabled?: boolean;
  active?: boolean;
  tone?: "stone" | "gold" | "red" | "green" | "violet" | "teal" | "orange";
  size?: number;
}) {
  // v8: 모두 금테 원 — 안쪽 색으로 종류를 구분한다
  const toneBg: Record<string, string> = {
    stone: "#5a5248, #2a241e 60%, #120e0a",
    gold: "#ffd27a, #b8700c 60%, #4a2804",
    red: "#ff7a6a, #a3221b 60%, #3a0806",
    green: "#8af07a, #2a8a2a 60%, #0a3a0a",
    violet: "#c9a2ff, #6a2ac0 60%, #24084a",
    teal: "#7af0e0, #1a8a8a 60%, #063a3a",
    orange: "#ffb46a, #c8601a 60%, #4a1a04",
  };
  return (
    <div className="absolute flex flex-col items-center" style={{ left: x, top: y, transform: "translate(-50%, -50%)" }}>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className={cx(
          "ec-ring ec-ring-thin relative flex items-center justify-center text-white transition-transform active:scale-95 [&_svg]:drop-shadow-[0_1px_0_#000]",
          active && "scale-110 ring-[3px] ring-amber-200",
          disabled && "opacity-55 grayscale",
        )}
        style={{
          width: size,
          height: size,
          background: `radial-gradient(circle at 50% 30%, ${toneBg[tone]}) padding-box, conic-gradient(from 200deg, #fff0b3, #c98a1e, #6b3f0a, #f6c759, #fff3c9, #a3660f, #5a3407, #e7b042, #fff0b3) border-box`,
        }}
      >
        {children}
      </button>
      {label ? <div className="pointer-events-none relative z-10 mt-1 rounded-sm border border-black bg-gradient-to-b from-[#3a4246] to-[#15191b] px-1 font-mono text-[11px] leading-tight font-bold whitespace-nowrap text-amber-100 shadow-[0_1px_2px_black]">{label}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 웨이브 미리보기                                                        */
/* ------------------------------------------------------------------ */

export function WavePreview({
  wave,
  index,
  x,
  y,
  canCall,
  locked,
  bonus,
  onCall,
  fresh = [],
}: {
  fresh?: string[];
  wave: WaveDef;
  index: number;
  x: number;
  y: number;
  canCall: boolean;
  locked: boolean;
  bonus: number;
  onCall: () => void;
}) {
  const list = waveSummary(wave);
  const left = Math.max(8, Math.min(720 - 218, x - 105));
  const top = y > 200 ? y - 150 : y + 24;
  return (
    <div className="panel-stone absolute z-20 w-[210px] animate-pop-in rounded-lg border border-amber-500/50 p-2" style={{ left, top }} onPointerDown={(e) => e.stopPropagation()}>
      <p className="flex items-center gap-1 text-[12px] font-extrabold text-amber-100">
        <Skull className="size-3.5" /> 웨이브 {index + 1}
        {wave.tag === "BOSS" ? <span className="rounded bg-red-800 px-1 text-[10.5px] text-red-100">보스</span> : wave.tag === "FINAL" ? <span className="rounded bg-amber-800 px-1 text-[10.5px]">최종</span> : wave.tag === "CRISIS" ? <span className="rounded bg-orange-900 px-1 text-[10.5px]">고비</span> : null}
      </p>
      <div className="mt-1 flex flex-wrap gap-1">
        {list.map((e) => (
          <div key={e.enemy} className={cx("relative flex items-center gap-0.5 rounded py-0.5 pr-1.5 pl-0.5", fresh.includes(e.enemy) ? "bg-amber-900/60 ring-1 ring-amber-400/70" : "bg-black/50")}>
            <SpriteToken id={ENEMIES[e.enemy].sprite} size={22} animate={false} />
            <span className="text-[11.5px] font-bold text-bone">
              {ENEMIES[e.enemy].name} <span className="font-mono text-amber-200">x{e.count}</span>
              {enemyTags(e.enemy as keyof typeof ENEMIES)
                .slice(0, 2)
                .map((t) => (
                  <span key={t.icon} className="ml-0.5 text-[10.5px] text-sky-200" title={t.text}>
                    {t.icon}
                  </span>
                ))}
            </span>
            {fresh.includes(e.enemy) ? <span className="absolute -top-1.5 -right-1 rounded bg-amber-400 px-0.5 text-[8.5px] font-black text-black">NEW</span> : null}
          </div>
        ))}
      </div>
      {locked ? (
        <p className="mt-1.5 flex items-center gap-1 text-[11.5px] font-bold text-stone-400">
          <Lock className="size-3" /> 조기 호출은 {FEATURE_TEXT.EARLY_CALL}
        </p>
      ) : (
        <GameButton variant="primary" className="mt-1.5 h-8 w-full text-[12px]" disabled={!canCall} onClick={onCall}>
          {canCall ? (
            <>
              <Swords className="size-3.5" /> {index === 0 ? "지금 시작" : "조기 호출"} {bonus > 0 ? `· ◆+${bonus} · 골드 +3%` : ""}
            </>
          ) : (
            "현재 웨이브가 모두 나온 뒤 호출 가능"
          )}
        </GameButton>
      )}
      <p className="mt-1 text-center text-[10.5px] text-ash">✈비행 ✚회복 ★영웅 ☠보스 · 적을 누르면 약점</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 군주 패널                                                            */
/* ------------------------------------------------------------------ */

function Arc({ frac, color, size, width = 4 }: { frac: number; color: string; size: number; width?: number }) {
  const r = size / 2 - width / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} className="pointer-events-none absolute inset-0 -rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(0,0,0,0.7)" strokeWidth={width} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={width} strokeDasharray={`${c * Math.max(0, Math.min(1, frac))} ${c}`} strokeLinecap="round" />
    </svg>
  );
}

/** 톱니 테두리 (v8 스킬 버튼) — 금빛 톱니바퀴 */
function gearPoints(size: number, teeth = 10): string {
  const c = size / 2;
  const R = c - 0.5;
  const r = c - 4.5;
  const pts: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    for (const [f, rad] of [[0, r], [0.12, R], [0.38, R], [0.5, r]] as const) {
      const a = a0 + step * f;
      pts.push(`${(c + Math.cos(a) * rad).toFixed(1)},${(c + Math.sin(a) * rad).toFixed(1)}`);
    }
  }
  return pts.join(" ");
}
function GearFrame({ size, active }: { size: number; active: boolean }) {
  return (
    <svg width={size} height={size} className="pointer-events-none absolute inset-0" aria-hidden>
      <defs>
        <radialGradient id={`gear-${active ? 1 : 0}`} cx="50%" cy="35%" r="65%">
          <stop offset="0" stopColor={active ? "#fff3b0" : "#c8c8c8"} />
          <stop offset="0.55" stopColor={active ? "#e0a020" : "#7a7a7a"} />
          <stop offset="1" stopColor={active ? "#7a4306" : "#3a3a3a"} />
        </radialGradient>
      </defs>
      <polygon points={gearPoints(size)} fill={`url(#gear-${active ? 1 : 0})`} stroke="#1a0e05" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

export function LordPanel({
  lordId,
  hpFrac,
  deadFor,
  selected,
  moveLocked,
  skillLocked,
  cds,
  maxCds,
  aimSlot,
  tier,
  upgradeCost,
  canUpgrade,
  onUpgrade,
  onLord,
  onSkill,
  onInfo,
  upgradeInfo,
}: {
  onInfo: (text: string) => void;
  upgradeInfo: string;
  lordId: keyof typeof LORDS;
  hpFrac: number;
  deadFor: number | null;
  selected: boolean;
  moveLocked: boolean;
  skillLocked: boolean;
  cds: [number, number];
  maxCds: [number, number];
  aimSlot: 0 | 1 | null;
  tier: Tier;
  upgradeCost: number | null;
  canUpgrade: boolean;
  onUpgrade: () => void;
  onLord: () => void;
  onSkill: (slot: 0 | 1) => void;
}) {
  const def = LORDS[lordId];
  const upPress = usePress(onUpgrade, () => onInfo(upgradeInfo));
  return (
    <div className="pointer-events-none absolute bottom-2 left-2 z-10 flex items-end gap-1.5 *:pointer-events-auto" onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" onClick={onLord} className="relative size-[60px] rounded-full" aria-label="군주 선택">
        <div className={cx("ec-ring ec-ring-red absolute inset-[5px] flex items-center justify-center overflow-hidden", selected && "ring-[3px] ring-yellow-300")}>
          <div className={cx(deadFor !== null && "brightness-[0.3] grayscale")}>
            <SpriteToken id={lordId} size={50} animate={false} />
          </div>
        </div>
        <Arc frac={deadFor !== null ? 0 : hpFrac} color={hpFrac > 0.35 ? "#4ade80" : "#ef4444"} size={60} width={5} />
        {deadFor !== null ? (
          <span className="absolute inset-0 flex flex-col items-center justify-center font-mono text-[15px] font-black text-white [text-shadow:0_1px_3px_black]">
            {Math.ceil(deadFor)}
            <span className="text-[9.5px] font-bold text-stone-300">부활</span>
          </span>
        ) : null}
        {moveLocked ? (
          <span className="absolute -top-1 -right-1 flex items-center gap-0.5 rounded bg-black/90 px-1 text-[9.5px] font-bold text-stone-300">
            <Lock className="size-2.5" /> {FEATURE_TEXT.LORD_MOVE}
          </span>
        ) : null}
        <span className="ec-text absolute -bottom-1.5 left-1/2 -translate-x-1/2 text-[12px] whitespace-nowrap">{def.name}</span>
        <span className={cx("absolute -top-0.5 -left-0.5 z-10 flex size-[20px] items-center justify-center rounded-full border-2 border-black text-[11.5px] font-black shadow-[0_1px_2px_black]", tier === 4 ? "bg-gradient-to-b from-fuchsia-300 to-fuchsia-800 text-white" : "bg-gradient-to-b from-[#fff3b0] to-[#c8800c] text-[#3a1a02]")}>
          {TIER_NAME[tier]}
        </span>
      </button>
      <button
        type="button"
        {...upPress}
        disabled={upgradeCost === null}
        aria-label="군주 강화"
        className={cx(
          "ec-btn mb-1 h-[48px] w-[46px] flex-col gap-0 px-0 leading-none",
          upgradeCost === null ? "ec-btn-violet" : canUpgrade ? "ec-btn-gold" : "ec-btn-dark",
        )}
      >
        {upgradeCost === null ? (
          <span className="text-[10.5px] font-black text-fuchsia-100">MAX</span>
        ) : skillLocked ? (
          <>
            <Lock className="size-3.5 text-stone-400" />
            <span className="mt-0.5 text-[9.5px] font-bold text-stone-400">강화</span>
          </>
        ) : (
          <>
            <span className="flex items-center text-[11.5px]">
              <ChevronsUp className="size-3" strokeWidth={3} />
              강화
            </span>
            <span className="text-[11.5px]">→{TIER_NAME[(tier + 1) as Tier]}</span>
            <span className="mt-0.5 rounded-sm bg-black/50 px-0.5 font-mono text-[10.5px] font-bold text-violet-100">◆{upgradeCost}</span>
          </>
        )}
      </button>
      {def.skills.map((sk, i) => (
        <SkillButton
          key={sk.id}
          skillId={sk.id}
          slot={i as 0 | 1}
          cd={cds[i]}
          maxCd={maxCds[i]}
          aiming={aimSlot === i}
          locked={skillLocked}
          lordDown={deadFor !== null}
          onSkill={onSkill}
          onInfo={onInfo}
        />
      ))}
    </div>
  );
}

function SkillButton({
  skillId,
  slot,
  cd,
  maxCd,
  aiming,
  locked,
  lordDown,
  onSkill,
  onInfo,
}: {
  skillId: keyof typeof SKILLS;
  slot: 0 | 1;
  cd: number;
  maxCd: number;
  aiming: boolean;
  locked: boolean;
  lordDown: boolean;
  onSkill: (slot: 0 | 1) => void;
  onInfo: (text: string) => void;
}) {
  const skill = SKILLS[skillId];
  const ready = cd <= 0;
  const Icon = SKILL_ICON[skillId] ?? Zap;
  const press = usePress(
    () => onSkill(slot),
    () => onInfo(`${skill.name} (대기 ${Math.round(maxCd)}초${skill.aimed ? " · 지점 지정" : " · 즉시"}) — ${skill.desc}`),
  );
  return (
    <div className="mb-0.5 flex flex-col items-center">
      <button type="button" {...press} aria-label={skill.name} className={cx("relative size-[50px] rounded-full", aiming && "scale-110")}>
        <GearFrame size={50} active={ready && !locked && !lordDown} />
        <div
          className={cx(
            "absolute inset-[7px] flex items-center justify-center overflow-hidden rounded-full border-2 border-black",
            ready && !locked && !lordDown ? "bg-[radial-gradient(circle_at_50%_30%,#7ad8ff,#1a6ac0_60%,#0a2a5a)]" : "bg-[radial-gradient(circle_at_50%_30%,#6a6a72,#2a2a30)]",
            aiming && "ring-[3px] ring-sky-300",
          )}
        >
          {locked ? <Lock className="size-4 text-stone-300" /> : <Icon className={cx("size-[22px] drop-shadow-[0_1px_0_#000]", ready ? "text-white" : "text-stone-300")} strokeWidth={2.5} />}
          {/* 대기 — 시계 방향으로 걷히는 어둠 */}
          {!ready && !locked ? (
            <span className="absolute inset-0" style={{ background: `conic-gradient(rgb(0 0 0 / 0.65) ${(cd / Math.max(1, maxCd)) * 360}deg, transparent 0)` }} />
          ) : null}
          {!ready && !locked ? <span className="ec-text absolute inset-0 flex items-center justify-center text-[15px]">{Math.ceil(cd)}</span> : null}
        </div>
      </button>
      <span className="ec-text -mt-0.5 max-w-[60px] truncate text-[11px]">{skill.name}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 개체 정보 바                                                          */
/* ------------------------------------------------------------------ */

export function InfoBar({ title, sub, desc }: { title: ReactNode; sub?: ReactNode; desc?: ReactNode }) {
  return (
    <div className="glass-panel pointer-events-none absolute bottom-2 left-1/2 z-10 w-[260px] -translate-x-1/2 px-2.5 py-1.5 text-center">
      <p className="ec-gold text-[14px]">{title}</p>
      {sub ? <p className="font-mono text-[11.5px] text-bone/80">{sub}</p> : null}
      {desc ? <p className="text-[11.5px] leading-snug text-ash">{desc}</p> : null}
    </div>
  );
}

export function branchLabel(card: CardRef, b: Branch): string {
  const def = card.kind === "MONSTER" ? MONSTERS[card.id] : TRAPS[card.id];
  return def.branches[b].name;
}

export const TIER_NAME: Record<Tier, string> = { 1: "Ⅰ", 2: "Ⅱ", 3: "Ⅲ", 4: "Ⅳ" };

/* ------------------------------------------------------------------ */
/* 일시정지                                                              */
/* ------------------------------------------------------------------ */

export function PauseMenu({ onResume, onRestart, onSettings, onQuit }: { onResume: () => void; onRestart: () => void; onSettings: () => void; onQuit: () => void }) {
  // 진행이 사라지는 버튼(다시 시작 · 나가기)은 한 번 더 눌러 확정 — 실수 터치 방지
  const [confirm, setConfirm] = useState<"restart" | "quit" | null>(null);
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70" onPointerDown={(e) => e.stopPropagation()}>
      <div className="panel-stone flex w-[270px] animate-pop-in flex-col gap-2 rounded-xl p-4 pt-1">
        <Ribbon color="teal" className="-mx-8 -mt-6 mb-1">
          일시정지
        </Ribbon>
        <GameButton variant="primary" className="h-11 text-[14px]" onClick={onResume}>
          <Play className="size-4 fill-current" /> 계속
        </GameButton>
        <GameButton className={cx("h-10 text-[13px]", confirm === "restart" && "border-amber-400 text-amber-200")} onClick={() => (confirm === "restart" ? onRestart() : setConfirm("restart"))}>
          <RotateCcw className="size-4" /> {confirm === "restart" ? "한 번 더 누르면 재시작" : "다시 시작"}
        </GameButton>
        <GameButton className="h-10 text-[13px]" onClick={onSettings}>
          <Settings className="size-4" /> 설정
        </GameButton>
        <GameButton variant="danger" className="h-10 text-[13px]" onClick={() => (confirm === "quit" ? onQuit() : setConfirm("quit"))}>
          <X className="size-4" /> {confirm === "quit" ? "한 번 더 누르면 나가요 (보상 없음)" : "포기하고 나가기"}
        </GameButton>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 결과                                                                 */
/* ------------------------------------------------------------------ */

const DEFEAT_TIPS = [
  "길 위 몬스터로 적을 붙잡고, 길옆 포탑으로 쏘세요. 저지가 없으면 포탑이 혼자 버티지 못해요.",
  "보조 코어가 무너지면 마력과 지휘 한도가 줄어요. 갈림길을 먼저 지키세요.",
  "강화는 새로 소환하는 것보다 효율이 좋을 때가 많아요. Ⅲ단계를 노리세요.",
  "조기 호출로 웨이브가 겹치면 진형이 무너져요. 욕심은 버틸 수 있을 때만.",
  "군주를 위험한 갈림길로 옮기고 스킬로 무리를 끊으세요.",
];

export function ResultPanel({
  result,
  stage,
  report,
  damage,
  bestCombo,
  tip,
  starRule,
  hasNext,
  onNext,
  onRetry,
  onWorld,
  onLegion,
}: {
  result: StageResult;
  stage: StageDef;
  report?: string;
  damage?: DamageRow[];
  bestCombo?: number;
  tip?: string | null;
  starRule?: [number, number];
  hasNext: boolean;
  onNext: () => void;
  onRetry: () => void;
  onWorld: () => void;
  onLegion: () => void;
}) {
  const { outcome, reward } = result;
  const win = outcome.victory;
  const mins = Math.floor(outcome.timeSec / 60);
  const secs = Math.floor(outcome.timeSec % 60);
  const challengeGold = result.challenge?.met && !result.challenge.already ? result.challenge.gold : 0;
  const tipText = tip ?? (!win ? DEFEAT_TIPS[stage.index % DEFEAT_TIPS.length] : null);
  const hasDetails = result.unlocks.length > 0 || !!result.challenge || !!result.endless || !!damage?.length || !!starRule || !!tipText;
  return (
    // 결과 화면 (v8): 빛줄기 배경 + 별 + 리본 제목 + 슬레이트 패널. 내용이 넘치면 패널 가운데만 스크롤, 버튼 줄은 아래 고정.
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center overflow-hidden bg-black/80 px-2 py-2" onPointerDown={(e) => e.stopPropagation()}>
      {/* 회전 빛줄기 */}
      <div
        className="animate-ec-spin pointer-events-none absolute top-1/2 left-1/2 -mt-[450px] -ml-[450px] size-[900px] rounded-full"
        style={{
          background: win
            ? "repeating-conic-gradient(from 0deg, rgb(255 220 120 / 0.28) 0 7deg, transparent 7deg 20deg)"
            : "repeating-conic-gradient(from 0deg, rgb(180 40 30 / 0.22) 0 7deg, transparent 7deg 20deg)",
          maskImage: "radial-gradient(circle, black 15%, transparent 60%)",
          WebkitMaskImage: "radial-gradient(circle, black 15%, transparent 60%)",
        }}
      />
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: win ? "radial-gradient(50% 45% at 50% 18%, rgb(255 230 140 / 0.45), transparent 70%)" : "radial-gradient(50% 45% at 50% 18%, rgb(200 40 30 / 0.35), transparent 70%)" }}
      />
      {/* 별 */}
      {win ? (
        <div className="relative z-10 flex h-[46px] items-end gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className={cx("animate-ec-star", i === 1 ? "-translate-y-2" : "", i >= reward.stars && "brightness-[0.35] grayscale")} style={{ animationDelay: `${0.15 + i * 0.18}s` }}>
              <GameIcon name="star" size={i === 1 ? 50 : 40} />
            </span>
          ))}
        </div>
      ) : (
        <div className="relative z-10 flex h-[46px] items-end">
          <span className="animate-ec-drop">
            <GameIcon name="skull" size={44} />
          </span>
        </div>
      )}
      {/* 리본 제목 */}
      <div className="animate-ec-drop relative z-20 -mb-4 w-[360px]">
        <Ribbon color={win ? "gold" : "red"} className="h-[50px]">
          <span className="text-[26px]">{win ? "던전 수호 성공!" : "코어 함락"}</span>
        </Ribbon>
      </div>
      <div className={cx("panel-stone relative z-10 flex min-h-0 w-[640px] shrink animate-pop-in flex-col overflow-hidden rounded-xl")} style={{ boxShadow: win ? "0 0 30px rgb(251 191 36 / 0.35)" : "0 0 30px rgb(185 28 28 / 0.4)" }}>
        <div className="game-scroll min-h-0 flex-1 px-3 pt-5 pb-1.5">
          <div className="text-center">
            <p className="text-[12px] font-bold text-stone-300">
              {stage.difficulty === "HEROIC" ? "영웅 " : ""}
              {stageLabelS(stage.index)} {stage.name}
              {win ? null : ` · 웨이브 ${outcome.wavesCleared}/${stage.waves.length} 처리`}
            </p>
            {report ? <p className="text-[12px] leading-snug text-bone/70 italic">{report}</p> : null}
          </div>

          <div className={cx("mt-2 grid gap-2", hasDetails ? "grid-cols-2" : "mx-auto max-w-[320px] grid-cols-1")}>
            <div className="flex flex-col gap-1.5">
              <div className="grid grid-cols-4 gap-1 text-center">
                <Stat icon={<GameIcon name="heart" size={13} />} label="생명" value={`${outcome.lives}`} />
                <Stat icon={<GameIcon name="swords" size={13} />} label="처치" value={`${outcome.kills}`} />
                <Stat icon={<Timer className="size-3 text-sky-300" />} label="시간" value={`${mins}:${String(secs).padStart(2, "0")}`} />
                <Stat icon={<ChevronsUp className="size-3 text-violet-300" />} label="조기 호출" value={`${outcome.earlyCalls}`} />
              </div>

              <div className="ec-plank p-2">
                <Row label={result.label ?? (win ? (reward.firstClear ? "최초 클리어" : "반복 클리어") : "패배 보상")} value={reward.base} />
                {reward.starBonus ? <Row label={`새 별 ${reward.newStars}개`} value={reward.starBonus} icon={<Star className="size-3 fill-amber-300 text-amber-300" />} /> : null}
                {reward.greedBonus ? <Row label={`욕심의 대가 (조기 호출 ${outcome.earlyCalls}회)`} value={reward.greedBonus} /> : null}
                {challengeGold ? <Row label="도전 과제 달성" value={challengeGold} /> : null}
                <div className="mt-1 flex items-center justify-between border-t border-amber-900/50 pt-1">
                  <span className="ec-text text-[13px]">합계</span>
                  <span className="ec-gold flex items-center gap-1 text-[20px]">
                    <GameIcon name="coin" size={20} /> +{fmt(reward.total + challengeGold)}
                  </span>
                </div>
                {reward.newStars > 0 ? (
                  <p className="mt-1 flex items-center justify-center gap-1 rounded bg-amber-950/60 py-0.5 text-[12px] font-bold text-amber-200">
                    <Star className="size-3 fill-amber-300 text-amber-300" /> 새 별 {reward.newStars}개 — 특성 트리에 쓸 수 있어요
                  </p>
                ) : null}
              </div>
            </div>

            {hasDetails ? (
              <div className="flex min-w-0 flex-col gap-1.5">
                {result.unlocks.length ? (
                  <div className="rounded-lg border border-emerald-700/60 bg-emerald-950/40 px-2 py-1">
                    {result.unlocks.map((u) => (
                      <p key={u} className="text-[12px] leading-snug font-bold text-emerald-200">
                        ✦ {u}
                      </p>
                    ))}
                  </div>
                ) : null}
                {result.challenge ? (
                  <p className={cx("text-[12px] leading-snug font-bold", result.challenge.met || result.challenge.already ? "text-emerald-300" : "text-ash")}>
                    {result.challenge.met || result.challenge.already ? "✔" : "○"} 도전 과제 · {result.challenge.text}
                    {result.challenge.already ? " (달성함)" : result.challenge.met ? ` (+${fmt(result.challenge.gold)} G)` : ` — 달성 시 ${fmt(result.challenge.gold)} G`}
                  </p>
                ) : null}
                {result.endless ? (
                  <p className="text-[12px] font-bold text-violet-200">
                    끝없는 심연 {result.endless.waves}웨이브 버팀 · 최고 {result.endless.best}
                    {result.endless.newBest ? " — 새 기록!" : ""}
                  </p>
                ) : null}
                {damage && damage.length ? (
                  <div className="rounded-lg bg-black/35 px-2 py-1.5 text-[11.5px]">
                    <p className="mb-1 flex items-center justify-between font-bold text-ash">
                      <span>피해 기여</span>
                      {bestCombo && bestCombo >= 3 ? <span className="text-amber-200">최고 {bestCombo} 연속 처치</span> : null}
                    </p>
                    <div className="flex flex-col gap-[3px]">
                      {damage.map((d, i) => (
                        <div key={d.name} className="relative h-[16px] overflow-hidden rounded-[3px] bg-white/5">
                          <div
                            className={cx("absolute inset-y-0 left-0 origin-left animate-bar-grow bg-gradient-to-r", i === 0 ? "from-amber-300 to-orange-600" : "from-violet-400/80 to-indigo-700/70")}
                            style={{ width: `${Math.max(4, (d.value / (damage[0].value || 1)) * 100)}%`, animationDelay: `${0.15 + i * 0.08}s` }}
                          />
                          <span className="absolute inset-0 flex items-center gap-1.5 px-1.5 leading-none [text-shadow:0_1px_2px_black]">
                            <span className="w-2 font-black text-amber-100">{i + 1}</span>
                            <span className="min-w-0 flex-1 truncate font-bold text-parchment">{d.name}</span>
                            <span className="font-mono font-bold text-white">{d.pct}%</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                {starRule ? (
                  <p className="text-[11px] leading-snug text-ash">
                    ★ 클리어 · ★★ 생명 {starRule[0]}+ · ★★★ 생명 {starRule[1]}+
                  </p>
                ) : null}
                {tipText ? <p className={cx("text-[12px] leading-snug", tip ? "text-sky-200" : "text-ash")}>TIP · {tipText}</p> : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 gap-1.5 border-t-2 border-black/50 bg-black/30 px-3 py-2">
          <GameButton className="h-11 flex-1 text-[13px]" onClick={onWorld}>
            <GameIcon name="flag" size={18} /> 월드맵
          </GameButton>
          <GameButton className="h-11 flex-1 text-[13px]" onClick={onLegion}>
            <GameIcon name="helmet" size={18} /> 군단
          </GameButton>
          <GameButton variant={win && hasNext ? "secondary" : "danger"} className="h-11 flex-1 text-[13px]" onClick={onRetry}>
            <RotateCcw className="size-4" strokeWidth={3} /> 다시
          </GameButton>
          {win && hasNext ? (
            <GameButton variant="primary" className="h-11 flex-[1.4] text-[15px]" onClick={onNext}>
              다음 스테이지 <ArrowDownToLine className="size-4 -rotate-90" strokeWidth={3} />
            </GameButton>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-md border border-black/70 bg-gradient-to-b from-[#1a2023] to-[#262e31] py-1 shadow-[inset_0_1px_2px_rgb(0_0_0/0.6)]">
      <p className="flex items-center justify-center gap-0.5 text-[11px] font-bold text-stone-300">
        {icon}
        {label}
      </p>
      <p className="ec-num text-[15px] text-amber-100">{value}</p>
    </div>
  );
}

function Row({ label, value, icon }: { label: string; value: number; icon?: ReactNode }) {
  return (
    <div className="flex items-center justify-between text-[12px]">
      <span className="flex items-center gap-1 text-bone/80">
        {icon}
        {label}
      </span>
      <span className="font-mono font-bold text-amber-100">+{fmt(value)}</span>
    </div>
  );
}



/** 실시간 딜 미터 — 이번 전투 기록 (피해 · 처치 · 받은 피해) */
const METER_TABS = [
  { id: "dmg", label: "피해" },
  { id: "kill", label: "처치" },
  { id: "taken", label: "받은 피해" },
] as const;
type MeterTab = (typeof METER_TABS)[number]["id"];

export function DamageMeter({ damageBy, killsBy, takenBy, lordName, onClose }: { damageBy: Record<string, number>; killsBy: Record<string, number>; takenBy: Record<string, number>; lordName: string; onClose: () => void }) {
  const [tab, setTab] = useState<MeterTab>("dmg");
  const src = tab === "dmg" ? damageBy : tab === "kill" ? killsBy : takenBy;
  const rows = topDamage(src, lordName, 5);
  const total = Object.values(src).reduce((x, y) => x + y, 0);
  const top = rows[0]?.value || 1;
  const bar = tab === "taken" ? "from-red-500/80 to-red-800/60" : tab === "kill" ? "from-emerald-400/80 to-emerald-800/60" : "from-amber-400/85 to-orange-700/60";
  return (
    <div className="glass-panel absolute top-[40px] right-2 z-10 w-[176px] p-1.5" onPointerDown={(e) => e.stopPropagation()}>
      <div className="mb-1 flex items-center gap-0.5">
        {METER_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cx("rounded px-1.5 py-[2px] text-[11px] font-black", tab === t.id ? "bg-amber-400/90 text-black" : "text-ash")}
          >
            {t.label}
          </button>
        ))}
        <button type="button" aria-label="딜 미터 닫기" onClick={onClose} className="ml-auto rounded p-0.5 text-stone-400">
          <X className="size-3" />
        </button>
      </div>
      {rows.length ? (
        <div className="flex flex-col gap-[3px]">
          {rows.map((r, i) => (
            <div key={r.name} className="relative h-[15px] overflow-hidden rounded-[3px] bg-white/5">
              <div className={cx("absolute inset-y-0 left-0 bg-gradient-to-r transition-[width] duration-300", bar, i ? "opacity-75" : "")} style={{ width: `${Math.max(4, (r.value / top) * 100)}%` }} />
              <span className="absolute inset-0 flex items-center justify-between px-1 text-[11px] leading-none font-bold text-bone [text-shadow:0_1px_2px_black]">
                <span className="truncate">{r.name}</span>
                <span className="ml-1 shrink-0 font-mono tabular-nums">
                  {fmt(r.value)} <span className="text-white/55">{r.pct}%</span>
                </span>
              </span>
            </div>
          ))}
          <p className="mt-0.5 text-right font-mono text-[10.5px] text-ash">합계 {fmt(Math.round(total))}</p>
        </div>
      ) : (
        <p className="text-[11px] text-ash">아직 기록이 없어요</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 웨이브 보상 카드 (12-17 ②)                                             */
/* ------------------------------------------------------------------ */

export function BoonPicker({ offer, wave, owned, more, onPick }: { offer: BoonPick[]; wave: number; owned: Record<string, number>; more: number; onPick: (i: number) => void }) {
  return (
    <div className="absolute inset-0 z-[55] flex items-center justify-center bg-black/65" onPointerDown={(e) => e.stopPropagation()}>
      <div className="flex animate-pop-in flex-col items-center gap-2">
        <Ribbon color="teal" className="mb-1">
          웨이브 {wave} 돌파 — 보상 카드 1장
        </Ribbon>
        <div className="flex gap-2.5">
          {offer.map((p, i) => {
            const b = BOONS[p.id];
            const merc = p.id === "merc" && p.card ? (p.card.kind === "MONSTER" ? MONSTERS[p.card.id] : TRAPS[p.card.id]) : null;
            return (
              <button
                key={`${p.id}-${i}`}
                type="button"
                onClick={() => onPick(i)}
                className="panel-stone flex h-[176px] w-[138px] flex-col items-center gap-1 rounded-xl border-2 px-2 pt-3 pb-2 text-center transition-transform hover:-translate-y-1 active:scale-95"
                style={{ borderColor: b.color }}
              >
                <span className="flex size-[58px] items-center justify-center rounded-full border-2 border-black text-[30px] leading-none font-black text-black shadow-[inset_0_-3px_0_rgb(0_0_0/0.25)]" style={{ background: `radial-gradient(circle at 50% 30%, #fff, ${b.color} 70%)` }}>
                  {p.card ? <SpriteToken id={cardSprite(p.card)} size={46} animate={false} /> : b.icon}
                </span>
                <span className="ec-gold text-[15px] leading-tight">{b.name}</span>
                <span className="text-[11.5px] leading-snug text-bone">{merc ? `${merc.name} 카드를 이번 판에 추가` : b.desc}</span>
                {owned[p.id] ? <span className="mt-auto text-[10px] text-ash">가진 수 {owned[p.id]} → {owned[p.id] + 1}</span> : <span className="mt-auto text-[10px] text-emerald-300">새 카드</span>}
              </button>
            );
          })}
        </div>
        <span className="text-[11px] text-ash">이번 판에서만 효과가 있어요{more > 0 ? ` · 남은 보상 ${more}장` : ""}</span>
      </div>
    </div>
  );
}
