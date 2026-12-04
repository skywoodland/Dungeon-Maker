"use client";

/**
 * 전투 화면 DOM 부품 (SPEC_V4 §4) — 원형 메뉴 · 군주 패널 · 웨이브 미리보기 · 일시정지 · 결과
 */

import { ArrowDownToLine, ChevronsUp, Coins, Flag, Heart, Lock, Pause, Play, RotateCcw, Settings, Skull, Star, Swords, Timer, Users, X } from "lucide-react";
import type { ReactNode } from "react";

import { ENEMIES, FEATURE_TEXT, LORDS, MONSTERS, SKILLS, TRAPS } from "@/data/balance";
import { waveSummary } from "@/data/stages";
import type { StageResult } from "@/store/useGameStore";
import type { Branch, CardRef, StageDef, Tier, WaveDef } from "@/types/game";

import { GameButton, Stars, cx, fmt } from "../ui/GameUI";
import { SpriteToken } from "../ui/SpriteToken";
import { stageLabelS } from "../ui/labels";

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
  const toneCls: Record<string, string> = {
    stone: "border-stone-400/70 from-stone-700 to-stone-950",
    gold: "border-amber-300 from-amber-600 to-amber-950",
    red: "border-red-300/80 from-red-700 to-red-950",
    green: "border-emerald-300/80 from-emerald-700 to-emerald-950",
    violet: "border-violet-300/80 from-violet-700 to-violet-950",
    teal: "border-teal-300/80 from-teal-700 to-teal-950",
    orange: "border-orange-300/80 from-orange-700 to-orange-950",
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
          "relative flex items-center justify-center rounded-full border-2 bg-gradient-to-b shadow-[0_3px_8px_rgb(0_0_0/0.8)] transition-transform active:scale-95",
          toneCls[tone],
          active && "scale-110 ring-[3px] ring-amber-200",
          disabled && "opacity-55 grayscale",
        )}
        style={{ width: size, height: size }}
      >
        {children}
      </button>
      {label ? <div className="pointer-events-none mt-0.5 rounded bg-black/80 px-1 font-mono text-[9.5px] leading-tight font-bold whitespace-nowrap text-amber-100">{label}</div> : null}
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
}: {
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
        {wave.tag === "BOSS" ? <span className="rounded bg-red-800 px-1 text-[9px] text-red-100">보스</span> : wave.tag === "FINAL" ? <span className="rounded bg-amber-800 px-1 text-[9px]">최종</span> : wave.tag === "CRISIS" ? <span className="rounded bg-orange-900 px-1 text-[9px]">고비</span> : null}
      </p>
      <div className="mt-1 flex flex-wrap gap-1">
        {list.map((e) => (
          <div key={e.enemy} className="flex items-center gap-0.5 rounded bg-black/50 py-0.5 pr-1.5 pl-0.5">
            <SpriteToken id={ENEMIES[e.enemy].sprite} size={22} animate={false} />
            <span className="text-[10px] font-bold text-bone">
              {ENEMIES[e.enemy].name} <span className="font-mono text-amber-200">x{e.count}</span>
            </span>
          </div>
        ))}
      </div>
      {locked ? (
        <p className="mt-1.5 flex items-center gap-1 text-[10px] font-bold text-stone-400">
          <Lock className="size-3" /> 조기 호출은 {FEATURE_TEXT.EARLY_CALL}
        </p>
      ) : (
        <GameButton variant="primary" className="mt-1.5 h-8 w-full text-[11px]" disabled={!canCall} onClick={onCall}>
          {canCall ? (
            <>
              <Swords className="size-3.5" /> {index === 0 ? "지금 시작" : "조기 호출"} {bonus > 0 ? `· ◆+${bonus} · 골드 +3%` : ""}
            </>
          ) : (
            "현재 웨이브가 모두 나온 뒤 호출 가능"
          )}
        </GameButton>
      )}
      <p className="mt-1 text-center text-[9px] text-ash">해골을 한 번 더 눌러도 호출돼요</p>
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
}: {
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
  return (
    <div className="absolute bottom-2 left-2 z-10 flex items-end gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
      <button type="button" onClick={onLord} className="relative size-[60px] rounded-full" aria-label="군주 선택">
        <div className={cx("absolute inset-[4px] flex items-center justify-center overflow-hidden rounded-full border-2 bg-gradient-to-b from-stone-800 to-black", selected ? "border-yellow-300" : "border-amber-700")}>
          <div className={cx(deadFor !== null && "brightness-[0.3] grayscale")}>
            <SpriteToken id={lordId} size={50} animate={false} />
          </div>
        </div>
        <Arc frac={deadFor !== null ? 0 : hpFrac} color={hpFrac > 0.35 ? "#4ade80" : "#ef4444"} size={60} width={5} />
        {deadFor !== null ? (
          <span className="absolute inset-0 flex flex-col items-center justify-center font-mono text-[15px] font-black text-white [text-shadow:0_1px_3px_black]">
            {Math.ceil(deadFor)}
            <span className="text-[8px] font-bold text-stone-300">부활</span>
          </span>
        ) : null}
        {moveLocked ? (
          <span className="absolute -top-1 -right-1 flex items-center gap-0.5 rounded bg-black/90 px-1 text-[8px] font-bold text-stone-300">
            <Lock className="size-2.5" /> {FEATURE_TEXT.LORD_MOVE}
          </span>
        ) : null}
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-black/85 px-1 text-[9px] font-extrabold whitespace-nowrap text-amber-100">{def.name}</span>
        <span className={cx("absolute -top-0.5 -left-0.5 flex size-[18px] items-center justify-center rounded-full border text-[10px] font-black", tier === 4 ? "border-fuchsia-300 bg-fuchsia-900 text-fuchsia-50" : "border-amber-400 bg-stone-900 text-amber-100")}>
          {TIER_NAME[tier]}
        </span>
      </button>
      <button
        type="button"
        onClick={onUpgrade}
        disabled={upgradeCost === null}
        aria-label="군주 강화"
        className={cx(
          "mb-1 flex h-[46px] w-[40px] flex-col items-center justify-center rounded-lg border-2 bg-gradient-to-b leading-none",
          upgradeCost === null ? "border-fuchsia-400/60 from-fuchsia-950 to-black" : canUpgrade ? "border-amber-300 from-amber-700 to-stone-950" : "border-stone-600 from-stone-800 to-stone-950 opacity-80",
        )}
      >
        {skillLocked ? null : <ChevronsUp className={cx("size-4", canUpgrade ? "text-amber-100" : "text-stone-400")} />}
        {upgradeCost === null ? (
          <span className="text-[9px] font-black text-fuchsia-100">MAX</span>
        ) : skillLocked ? (
          <Lock className="size-3.5 text-stone-400" />
        ) : (
          <>
            <span className="text-[9px] font-black text-bone">{TIER_NAME[(tier + 1) as Tier]}</span>
            <span className={cx("font-mono text-[9px] font-bold", canUpgrade ? "text-violet-200" : "text-stone-400")}>{upgradeCost}</span>
          </>
        )}
      </button>
      {def.skills.map((sk, i) => {
        const slot = i as 0 | 1;
        const ready = cds[slot] <= 0;
        const skill = SKILLS[sk.id];
        return (
          <button
            key={sk.id}
            type="button"
            onClick={() => onSkill(slot)}
            aria-label={skill.name}
            className={cx("relative mb-1 size-[46px] rounded-full", aimSlot === slot && "ring-[3px] ring-sky-300")}
          >
            <div
              className={cx(
                "absolute inset-[3px] flex flex-col items-center justify-center rounded-full border-2 bg-gradient-to-b text-center",
                ready && !skillLocked && deadFor === null ? "border-sky-300 from-sky-700 to-indigo-950" : "border-stone-600 from-stone-800 to-stone-950",
              )}
            >
              {skillLocked ? <Lock className="size-4 text-stone-400" /> : <span className="px-0.5 text-[8.5px] leading-[1.05] font-extrabold text-sky-50">{skill.name}</span>}
            </div>
            {!skillLocked ? <Arc frac={1 - cds[slot] / Math.max(1, maxCds[slot])} color={ready ? "#7dd3fc" : "#64748b"} size={46} width={3.5} /> : null}
            {!ready && !skillLocked ? <span className="absolute -top-1 right-0 rounded bg-black/85 px-0.5 font-mono text-[9px] font-bold text-stone-200">{Math.ceil(cds[slot])}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 개체 정보 바                                                          */
/* ------------------------------------------------------------------ */

export function InfoBar({ title, sub, desc }: { title: ReactNode; sub?: ReactNode; desc?: ReactNode }) {
  return (
    <div className="pointer-events-none absolute bottom-2 left-1/2 z-10 w-[250px] -translate-x-1/2 rounded-lg border border-amber-700/60 bg-black/85 px-2.5 py-1.5 text-center shadow-[0_0_14px_rgb(0_0_0/0.8)]">
      <p className="text-[12.5px] font-extrabold text-amber-100">{title}</p>
      {sub ? <p className="font-mono text-[10px] text-bone/80">{sub}</p> : null}
      {desc ? <p className="text-[10px] leading-snug text-ash">{desc}</p> : null}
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
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70" onPointerDown={(e) => e.stopPropagation()}>
      <div className="panel-stone flex w-[260px] animate-pop-in flex-col gap-2 rounded-xl p-4">
        <p className="flex items-center justify-center gap-1.5 text-[16px] font-extrabold text-bone">
          <Pause className="size-4" /> 일시정지
        </p>
        <GameButton variant="primary" className="h-11 text-[14px]" onClick={onResume}>
          <Play className="size-4 fill-current" /> 계속
        </GameButton>
        <GameButton className="h-10 text-[13px]" onClick={onRestart}>
          <RotateCcw className="size-4" /> 다시 시작
        </GameButton>
        <GameButton className="h-10 text-[13px]" onClick={onSettings}>
          <Settings className="size-4" /> 설정
        </GameButton>
        <GameButton variant="danger" className="h-10 text-[13px]" onClick={onQuit}>
          <X className="size-4" /> 포기하고 나가기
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
  hasNext,
  onNext,
  onRetry,
  onWorld,
  onLegion,
}: {
  result: StageResult;
  stage: StageDef;
  report?: string;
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
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/75" onPointerDown={(e) => e.stopPropagation()}>
      <div
        className={cx("panel-stone relative flex w-[470px] animate-pop-in flex-col rounded-xl border-2 p-3", win ? "border-amber-400/80" : "border-red-700/80")}
        style={{ boxShadow: win ? "0 0 40px rgb(251 191 36 / 0.3)" : "0 0 40px rgb(185 28 28 / 0.35)" }}
      >
        <div className="text-center">
          <p className="text-[10px] font-bold text-ash">
            {stage.difficulty === "HEROIC" ? "영웅 " : ""}
            {stageLabelS(stage.index)} {stage.name}
          </p>
          <p className={cx("text-[26px] leading-tight font-black tracking-tight", win ? "text-amber-200" : "text-red-300")}>{win ? "던전 수호 성공" : "코어 함락"}</p>
          {win ? <Stars count={reward.stars} size={26} className="mt-0.5" /> : <p className="text-[11px] text-ash">웨이브 {outcome.wavesCleared}/{stage.waves.length} 처리</p>}
          {win && report ? <p className="mt-1 text-[11px] text-bone/70 italic">{report}</p> : null}
        </div>

        <div className="mt-2 grid grid-cols-4 gap-1 text-center">
          <Stat icon={<Heart className="size-3 fill-red-500 text-red-500" />} label="남은 생명" value={`${outcome.lives}`} />
          <Stat icon={<Swords className="size-3 text-amber-300" />} label="처치" value={`${outcome.kills}`} />
          <Stat icon={<Timer className="size-3 text-sky-300" />} label="시간" value={`${mins}:${String(secs).padStart(2, "0")}`} />
          <Stat icon={<ChevronsUp className="size-3 text-violet-300" />} label="조기 호출" value={`${outcome.earlyCalls}`} />
        </div>

        <div className="mt-2 rounded-lg border border-amber-800/50 bg-black/45 p-2">
          <Row label={win ? (reward.firstClear ? "최초 클리어" : "반복 클리어") : "패배 보상"} value={reward.base} />
          {reward.starBonus ? <Row label={`새 별 ${reward.newStars}개`} value={reward.starBonus} icon={<Star className="size-3 fill-amber-300 text-amber-300" />} /> : null}
          {reward.greedBonus ? <Row label={`욕심의 대가 (조기 호출 ${outcome.earlyCalls}회)`} value={reward.greedBonus} /> : null}
          <div className="mt-1 flex items-center justify-between border-t border-amber-900/50 pt-1">
            <span className="text-[12px] font-extrabold text-amber-100">합계</span>
            <span className="flex items-center gap-1 font-mono text-[16px] font-black text-amber-200">
              <Coins className="size-4" /> +{fmt(reward.total)}
            </span>
          </div>
        </div>

        {result.unlocks.length ? (
          <div className="mt-1.5 rounded-lg border border-emerald-700/60 bg-emerald-950/40 px-2 py-1">
            {result.unlocks.map((u) => (
              <p key={u} className="text-[10.5px] font-bold text-emerald-200">
                ✦ {u}
              </p>
            ))}
          </div>
        ) : null}
        {!win ? <p className="mt-1.5 text-[10.5px] leading-snug text-ash">TIP · {DEFEAT_TIPS[stage.index % DEFEAT_TIPS.length]}</p> : null}

        <div className="mt-2.5 flex gap-1.5">
          <GameButton className="h-10 flex-1 text-[12px]" onClick={onWorld}>
            <Flag className="size-3.5" /> 월드맵
          </GameButton>
          <GameButton className="h-10 flex-1 text-[12px]" onClick={onLegion}>
            <Users className="size-3.5" /> 군단
          </GameButton>
          <GameButton className="h-10 flex-1 text-[12px]" onClick={onRetry}>
            <RotateCcw className="size-3.5" /> 다시
          </GameButton>
          {win && hasNext ? (
            <GameButton variant="primary" className="h-10 flex-[1.4] text-[13px]" onClick={onNext}>
              다음 <ArrowDownToLine className="size-3.5 -rotate-90" />
            </GameButton>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-md bg-black/45 py-1">
      <p className="flex items-center justify-center gap-0.5 text-[9px] text-ash">
        {icon}
        {label}
      </p>
      <p className="font-mono text-[13px] font-bold text-bone">{value}</p>
    </div>
  );
}

function Row({ label, value, icon }: { label: string; value: number; icon?: ReactNode }) {
  return (
    <div className="flex items-center justify-between text-[11px]">
      <span className="flex items-center gap-1 text-bone/80">
        {icon}
        {label}
      </span>
      <span className="font-mono font-bold text-amber-100">+{fmt(value)}</span>
    </div>
  );
}


