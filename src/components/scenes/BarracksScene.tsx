"use client";

/**
 * 군단 (SPEC_V3 §5·§6·§9) — 덱 편성(몬스터 6 · 함정 2 · 군주 1) · 골드 훈련 · Lv.10 진화 분기
 */

import { ArrowRight, Check, Coins, Crown, Gem, Lock, Plus, RotateCcw, Sparkles, Swords } from "lucide-react";
import { useState } from "react";

import {
  ALLY_BOSSES,
  ALLY_BOSS_IDS,
  BRANCHES,
  BRANCH_COST,
  BRANCH_RESET_COST,
  DECK_MONSTER_SLOTS,
  DECK_TRAP_SLOTS,
  LORD_MAX_LEVEL,
  MONSTERS,
  MONSTER_IDS,
  TRAPS,
  TRAP_IDS,
  TRAP_MAX_LEVEL,
  lordStatsAt,
  lordTrainCost,
  maxUnitLevel,
  monsterDisplayName,
  monsterStatsAt,
  shownSec,
  summonCost,
  trapStatsAt,
  trapUpgradeCost,
  unitTrainCost,
  xpToNext,
} from "@/data/balance";
import { SKILLS } from "@/data/skills";
import { playSfx } from "@/engine/sound";
import { canChooseBranch, useGameStore, type ActionFailReason, type UnlockNotice } from "@/store/useGameStore";
import type { AllyBossId, BranchChoice, MonsterId, TrapId } from "@/types/game";

import { ALLY_BOSS_ICON, MONSTER_ICON, TRAP_ICON, Token } from "../ui/EntityIcon";
import { SceneGuide } from "../ui/GuideCard";
import {
  BottomSheet,
  CurrencyHud,
  GameButton,
  OverlayButtons,
  SceneTopBar,
  Segmented,
  StatRow,
  TIER_LABEL,
  TIER_STYLE,
  cx,
  fmt,
  useToast,
} from "../ui/GameUI";
import { ZONE_LABEL, stageLabel, unlockText } from "../ui/labels";

type Tab = "MONSTER" | "TRAP" | "LORD";

const FAIL_TEXT: Record<ActionFailReason, string> = {
  LOCKED: "아직 해금되지 않았습니다",
  MAX_LEVEL: "최대 레벨입니다",
  NOT_ENOUGH_GOLD: "골드가 부족합니다",
  NOT_ENOUGH_MAGIC_STONE: "마력석이 부족합니다",
  NO_STAGE: "스테이지를 먼저 선택하세요",
  STAGE_LOCKED: "잠긴 스테이지입니다",
  NOT_CLEARED: "클리어하지 않은 스테이지입니다",
  NOT_READY: "아직 조건이 충족되지 않았습니다",
  DECK_FULL: "덱 슬롯이 가득 찼습니다 — 다른 카드를 먼저 빼세요",
  DECK_MIN: "몬스터는 최소 1종 편성해야 합니다",
};

function noticeText(n: UnlockNotice): string {
  switch (n.kind) {
    case "MONSTER":
      return `${MONSTERS[n.id].name} 해금!`;
    case "AWAKENING":
      return `${MONSTERS[n.id].name} 각성!`;
    case "TRAP":
      return `${TRAPS[n.id].name} 해금!`;
    case "LORD":
      return `군주 ${ALLY_BOSSES[n.id].name} 합류!`;
    case "BRANCH_READY":
      return `${MONSTERS[n.id].name} 진화 분기 선택 가능!`;
    case "RELIC_READY":
      return "유물 받기 가능!";
    default:
      return "새 스테이지 개방!";
  }
}

function XpBar({ lv, xp, max }: { lv: number; xp: number; max: number }) {
  const need = xpToNext(lv);
  const ratio = lv >= max ? 1 : Math.min(1, xp / need);
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/80 shadow-[inset_0_1px_2px_black]">
      <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-cyan-300" style={{ width: `${ratio * 100}%` }} />
    </div>
  );
}

function GoldButton({ cost, label, onClick, className }: { cost: number | null; label: string; onClick: () => void; className?: string }) {
  const gold = useGameStore((s) => s.gold);
  if (cost === null) {
    return (
      <GameButton disabled className={cx("h-10 text-[11px]", className)}>
        MAX
      </GameButton>
    );
  }
  const lack = gold < cost;
  return (
    <GameButton variant={lack ? "secondary" : "primary"} className={cx("h-10 flex-col gap-0 leading-none", className)} onClick={onClick}>
      <span className="text-[11px]">{lack ? "골드 부족" : label}</span>
      <span className={cx("mt-0.5 flex items-center gap-0.5 font-mono text-[10px]", lack ? "font-black text-red-400" : "text-amber-100")}>
        <Coins className="size-2.5" />
        {fmt(cost)}
      </span>
    </GameButton>
  );
}

/* ------------------------------------------------------------------ */
/* 덱 바                                                                */
/* ------------------------------------------------------------------ */

function DeckBar({ onOpenMonster }: { onOpenMonster: (id: MonsterId) => void }) {
  const deck = useGameStore((s) => s.deck);
  const unitLevels = useGameStore((s) => s.unitLevels);
  const unitBranches = useGameStore((s) => s.unitBranches);
  const trapLevels = useGameStore((s) => s.trapLevels);
  const lordLevels = useGameStore((s) => s.lordLevels);
  return (
    <div className="flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-800/50 bg-black/45 px-2 py-1.5">
      <span className="mr-0.5 text-[10px] font-extrabold tracking-widest text-amber-300">덱</span>
      {Array.from({ length: DECK_MONSTER_SLOTS }, (_, i) => {
        const id = deck.monsters[i];
        if (!id) return <EmptySlot key={i} />;
        const c = summonCost("MONSTER", id);
        return (
          <button key={id} type="button" onClick={() => onOpenMonster(id)} className="relative flex flex-col items-center active:scale-95">
            <Token icon={MONSTER_ICON[id]} tier={MONSTERS[id].tier} size="sm" />
            <span className="absolute -top-1 -left-1 rounded-full border border-black bg-sky-700 px-1 font-mono text-[9px] leading-[13px] font-black text-white">{c.mana}</span>
            <span className="max-w-[46px] truncate text-[9px] font-bold text-bone/80">
              {monsterDisplayName(id, unitBranches[id])} {unitLevels[id]}
            </span>
          </button>
        );
      })}
      <span className="mx-1 h-8 w-px bg-stone-700" />
      {Array.from({ length: DECK_TRAP_SLOTS }, (_, i) => {
        const id = deck.traps[i];
        if (!id) return <EmptySlot key={`t${i}`} />;
        const c = summonCost("TRAP", id);
        return (
          <div key={id} className="relative flex flex-col items-center">
            <Token icon={TRAP_ICON[id]} tone="trap" size="sm" />
            <span className="absolute -top-1 -left-1 rounded-full border border-black bg-sky-700 px-1 font-mono text-[9px] leading-[13px] font-black text-white">{c.mana}</span>
            <span className="max-w-[46px] truncate text-[9px] font-bold text-bone/80">
              {TRAPS[id].name} {trapLevels[id]}
            </span>
          </div>
        );
      })}
      <span className="mx-1 h-8 w-px bg-stone-700" />
      <div className="flex flex-col items-center">
        <Token icon={ALLY_BOSS_ICON[deck.lord]} tier="ELITE" size="sm" />
        <span className="max-w-[52px] truncate text-[9px] font-bold text-amber-200">
          {ALLY_BOSSES[deck.lord].name} {lordLevels[deck.lord]}
        </span>
      </div>
    </div>
  );
}

function EmptySlot() {
  return (
    <div className="flex flex-col items-center">
      <div className="flex size-9 items-center justify-center rounded-lg border border-dashed border-stone-700 bg-black/30 text-stone-600">
        <Plus className="size-4" />
      </div>
      <span className="text-[9px] text-stone-600">빈 칸</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 몬스터                                                                */
/* ------------------------------------------------------------------ */

function MonsterCard({ id, onOpen }: { id: MonsterId; onOpen: (id: MonsterId) => void }) {
  const lv = useGameStore((s) => s.unitLevels[id]);
  const xp = useGameStore((s) => s.unitXp[id] ?? 0);
  const branch = useGameStore((s) => s.unitBranches[id]);
  const inDeck = useGameStore((s) => s.deck.monsters.includes(id));
  const branchReady = useGameStore((s) => canChooseBranch(s, id));
  const m = MONSTERS[id];
  const owned = lv !== undefined;
  const t = TIER_STYLE[m.tier];
  return (
    <button
      type="button"
      onClick={() => onOpen(id)}
      className={cx(
        "relative flex flex-col items-center gap-0.5 rounded-xl border px-1 pt-2 pb-1.5 active:scale-95",
        inDeck ? "border-amber-400/80 bg-amber-950/40" : owned ? "border-stone-700 bg-black/40" : "border-stone-800 bg-black/25 opacity-70",
      )}
    >
      {inDeck ? <Check className="absolute top-1 right-1 size-3.5 rounded-full bg-amber-400 p-0.5 text-black" /> : null}
      {branchReady ? <span className="absolute top-1 left-1 size-2.5 animate-pulse rounded-full border border-black bg-red-500" aria-label="분기 선택 가능" /> : null}
      <Token icon={MONSTER_ICON[id]} tier={m.tier} locked={!owned} />
      <span className={cx("w-full truncate text-center text-[10.5px] font-bold", owned ? t.text : "text-stone-500")}>{monsterDisplayName(id, branch)}</span>
      {owned ? (
        <>
          <span className="font-mono text-[9.5px] text-bone/80">Lv.{lv}</span>
          <XpBar lv={lv} xp={xp} max={maxUnitLevel(m.tier)} />
        </>
      ) : (
        <span className="flex items-center gap-0.5 text-[9px] text-red-300/80">
          <Lock className="size-2.5" /> {unlockText(m.unlock)}
        </span>
      )}
    </button>
  );
}

function MonsterGrid({ onOpen }: { onOpen: (id: MonsterId) => void }) {
  const tiers = ["COMMON", "ADVANCED", "RARE", "ELITE"] as const;
  return (
    <div className="flex flex-col gap-2">
      {tiers.map((tier) => {
        const ids = MONSTER_IDS.filter((id) => MONSTERS[id].tier === tier);
        return (
          <section key={tier}>
            <p className={cx("mb-1 flex items-center gap-1 text-[11px] font-extrabold", TIER_STYLE[tier].text)}>
              {tier === "ELITE" ? <Crown className="size-3.5" /> : null}
              {TIER_LABEL[tier]}
              <span className="font-mono text-[10px] text-ash">
                마력 {summonCost("MONSTER", ids[0]).mana} · 지휘 {summonCost("MONSTER", ids[0]).command}
              </span>
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {ids.map((id) => (
                <MonsterCard key={id} id={id} onOpen={onOpen} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function BranchBox({ id, onResult }: { id: MonsterId; onResult: (t: string) => void }) {
  const branch = useGameStore((s) => s.unitBranches[id]);
  const ready = useGameStore((s) => canChooseBranch(s, id));
  const magicStone = useGameStore((s) => s.magicStone);
  const chooseBranch = useGameStore((s) => s.chooseBranch);
  const resetBranch = useGameStore((s) => s.resetBranch);
  const defs = BRANCHES[id];
  if (!defs) return null;
  const tier = MONSTERS[id].tier;
  const cost = BRANCH_COST[tier];

  const onChoose = (b: BranchChoice) => {
    const r = chooseBranch(id, b);
    playSfx(r.ok ? "UNLOCK" : "CLICK");
    onResult(r.ok ? `${defs[b === "A" ? 0 : 1].name} 진화!` : FAIL_TEXT[r.reason]);
  };
  const onReset = () => {
    const r = resetBranch(id);
    playSfx("CLICK");
    onResult(r.ok ? "진화 분기를 초기화했습니다" : FAIL_TEXT[r.reason]);
  };

  return (
    <div className="mt-2 rounded-lg border border-violet-800/60 bg-violet-950/25 p-2">
      <p className="flex items-center gap-1 text-[11px] font-black text-violet-200">
        <Sparkles className="size-3.5" /> Lv.10 진화 분기
        {!branch && !ready ? <span className="font-bold text-ash"> · Lv.10 달성 시 선택</span> : null}
      </p>
      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
        {(["A", "B"] as const).map((b, i) => {
          const d = defs[i];
          const on = branch === b;
          return (
            <div key={b} className={cx("flex flex-col gap-1 rounded-md border p-1.5", on ? "border-violet-300 bg-violet-900/50" : "border-stone-700 bg-black/40")}>
              <p className="text-[11.5px] font-extrabold text-bone">{d.name}</p>
              <p className="text-[10px] leading-snug text-stone-300">{d.description}</p>
              {on ? (
                <span className="mt-auto flex items-center gap-1 text-[10px] font-black text-violet-200">
                  <Check className="size-3" /> 선택됨
                </span>
              ) : ready ? (
                <GameButton variant={magicStone >= cost ? "primary" : "secondary"} className="mt-auto h-8 text-[10.5px]" onClick={() => onChoose(b)}>
                  선택 <Gem className="size-3" /> {cost}
                </GameButton>
              ) : null}
            </div>
          );
        })}
      </div>
      {branch ? (
        <GameButton className="mt-1.5 h-7 w-full text-[10px]" onClick={onReset}>
          <RotateCcw className="size-3" /> 분기 초기화 (마력석 {BRANCH_RESET_COST})
        </GameButton>
      ) : null}
    </div>
  );
}

function MonsterSheet({ id, onClose, onResult }: { id: MonsterId; onClose: () => void; onResult: (t: string) => void }) {
  const lv = useGameStore((s) => s.unitLevels[id]);
  const xp = useGameStore((s) => s.unitXp[id] ?? 0);
  const branch = useGameStore((s) => s.unitBranches[id]);
  const inDeck = useGameStore((s) => s.deck.monsters.includes(id));
  const trainUnit = useGameStore((s) => s.trainUnit);
  const toggleDeckMonster = useGameStore((s) => s.toggleDeckMonster);
  const m = MONSTERS[id];
  const owned = lv !== undefined;
  const level = lv ?? 1;
  const maxLv = maxUnitLevel(m.tier);
  const cur = monsterStatsAt(id, level, branch);
  const nxt = owned && level < maxLv ? monsterStatsAt(id, level + 1, branch) : null;
  const cost = owned ? unitTrainCost(m.tier, level, xp) : null;
  const sc = summonCost("MONSTER", id);

  const onTrain = () => {
    const r = trainUnit(id);
    if (!r.ok) {
      playSfx("CLICK");
      return onResult(FAIL_TEXT[r.reason]);
    }
    playSfx("LEVEL_UP");
    if (r.unlocked.length) setTimeout(() => playSfx("UNLOCK"), 450);
    onResult(r.unlocked.length ? `Lv.${r.newLevel} · ${r.unlocked.map(noticeText).join(" · ")}` : `${m.name} Lv.${r.newLevel}`);
  };
  const onToggle = () => {
    const r = toggleDeckMonster(id);
    playSfx("CLICK");
    if (!r.ok) onResult(FAIL_TEXT[r.reason]);
  };

  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-center gap-3">
        <Token icon={MONSTER_ICON[id]} tier={m.tier} size="lg" locked={!owned} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-lg font-black text-bone">{monsterDisplayName(id, branch)}</h3>
            <span className={cx("rounded border px-1.5 text-[9.5px] font-black", TIER_STYLE[m.tier].ring, TIER_STYLE[m.tier].text)}>{TIER_LABEL[m.tier]}</span>
          </div>
          <p className="text-[10.5px] text-ash">
            {ZONE_LABEL[m.zone]} · {m.role} · 마력 {sc.mana} · 지휘 {sc.command} · {owned ? `Lv.${level}/${maxLv}` : "미해금"}
          </p>
          {owned ? (
            <div className="mt-1 flex items-center gap-2">
              <XpBar lv={level} xp={xp} max={maxLv} />
              <span className="shrink-0 font-mono text-[9.5px] text-sky-200">{level >= maxLv ? "MAX" : `${xp}/${xpToNext(level)}`}</span>
            </div>
          ) : null}
        </div>
      </div>
      <p className="mt-2 text-[11.5px] leading-snug text-bone/80">{m.description}</p>
      <div className="mt-2 grid grid-cols-2 gap-1">
        <StatRow label="HP" value={cur.hp} next={nxt?.hp} />
        <StatRow label="ATK" value={cur.atk} next={nxt?.atk} />
        <StatRow label="ASPD" value={cur.aspd} />
        <StatRow label="이동" value={cur.moveSpeed} />
      </div>
      {m.awakening ? (
        <div className="mt-2 rounded-lg border border-amber-700/60 bg-amber-950/30 px-2 py-1.5 text-[11px] text-amber-100">
          <span className="font-black">✦ Lv.{m.awakening.level} 각성</span> · {m.awakening.description}
        </div>
      ) : null}
      {owned ? <BranchBox id={id} onResult={onResult} /> : null}
      <p className="mt-2 text-[10px] leading-snug text-stone-400">전투에 소환되면 경험치를 얻습니다 (덱에만 있고 소환하지 않으면 25%). 골드 훈련은 다음 레벨까지 남은 경험치를 채웁니다.</p>
      <div className="mt-2 flex gap-2">
        {owned ? (
          <>
            <GameButton variant={inDeck ? "secondary" : "primary"} className="h-10 flex-1 text-[12px]" onClick={onToggle}>
              {inDeck ? "덱에서 빼기" : "덱에 넣기"}
            </GameButton>
            <GoldButton cost={cost} label="훈련" onClick={onTrain} className="flex-1" />
          </>
        ) : (
          <div className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border border-red-900/60 bg-red-950/30 text-[12px] font-bold text-red-200">
            <Lock className="size-4" /> 해금 조건: {unlockText(m.unlock)}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

/* ------------------------------------------------------------------ */
/* 함정                                                                  */
/* ------------------------------------------------------------------ */

function TrapCard({ id, onResult }: { id: TrapId; onResult: (t: string) => void }) {
  const lv = useGameStore((s) => s.trapLevels[id]);
  const inDeck = useGameStore((s) => s.deck.traps.includes(id));
  const gold = useGameStore((s) => s.gold);
  const magicStone = useGameStore((s) => s.magicStone);
  const upgradeTrap = useGameStore((s) => s.upgradeTrap);
  const toggleDeckTrap = useGameStore((s) => s.toggleDeckTrap);
  const t = TRAPS[id];
  const owned = lv !== undefined;
  const level = lv ?? 1;
  const st = trapStatsAt(id, level);
  const nx = owned && level < TRAP_MAX_LEVEL ? trapStatsAt(id, level + 1) : null;
  const cost = owned ? trapUpgradeCost(level) : null;
  const sc = summonCost("TRAP", id);

  const onUpgrade = () => {
    const r = upgradeTrap(id);
    playSfx(r.ok ? "LEVEL_UP" : "CLICK");
    onResult(r.ok ? `${t.name} Lv.${r.newLevel}` : FAIL_TEXT[r.reason]);
  };
  const onToggle = () => {
    const r = toggleDeckTrap(id);
    playSfx("CLICK");
    if (!r.ok) onResult(FAIL_TEXT[r.reason]);
  };
  const lack = !!cost && (gold < cost.gold || magicStone < cost.magicStone);

  return (
    <div className={cx("flex flex-col gap-1.5 rounded-xl border p-2", inDeck ? "border-amber-400/80 bg-amber-950/30" : owned ? "border-orange-900/60 bg-black/50" : "border-stone-800 bg-black/30")}>
      <div className="flex items-center gap-2">
        <Token icon={TRAP_ICON[id]} tone="trap" size="sm" locked={!owned} />
        <div className="min-w-0 flex-1">
          <p className={cx("truncate text-[12px] font-extrabold", owned ? "text-bone" : "text-stone-500")}>{t.name}</p>
          <p className="font-mono text-[10px] text-ash">
            {ZONE_LABEL[t.zone]} · 마력 {sc.mana} · {owned ? `Lv.${level}` : "잠김"}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-2 font-mono text-[10px] text-bone/80">
        <span>
          ATK {st.atk}
          {nx ? <span className="text-emerald-300"> →{nx.atk}</span> : null}
        </span>
        {st.hp ? (
          <span>
            HP {st.hp}
            {nx?.hp ? <span className="text-emerald-300"> →{nx.hp}</span> : null}
          </span>
        ) : null}
      </div>
      {owned ? (
        <div className="flex gap-1">
          <GameButton variant={inDeck ? "secondary" : "primary"} className="h-9 flex-1 text-[10.5px]" onClick={onToggle}>
            {inDeck ? "빼기" : "덱에"}
          </GameButton>
          {cost ? (
            <GameButton variant={lack ? "secondary" : "primary"} className="h-9 flex-[1.4] flex-col gap-0 leading-none" onClick={onUpgrade}>
              <span className="text-[10.5px]">강화</span>
              <span className="mt-0.5 flex items-center gap-1 font-mono text-[9.5px]">
                <span className={gold < cost.gold ? "text-red-400" : "text-amber-100"}>
                  <Coins className="inline size-2.5" />
                  {fmt(cost.gold)}
                </span>
                <span className={magicStone < cost.magicStone ? "text-red-400" : "text-violet-200"}>
                  <Gem className="inline size-2.5" />
                  {fmt(cost.magicStone)}
                </span>
              </span>
            </GameButton>
          ) : (
            <GameButton disabled className="h-9 flex-[1.4] text-[10.5px]">
              MAX
            </GameButton>
          )}
        </div>
      ) : (
        <div className="flex h-9 items-center justify-center gap-1 rounded-lg border border-stone-800 bg-black/50 text-[10px] font-bold text-red-300/80">
          <Lock className="size-3" /> {unlockText(t.unlock)}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 군주                                                                  */
/* ------------------------------------------------------------------ */

function LordCard({ id, onResult }: { id: AllyBossId; onResult: (t: string) => void }) {
  const lv = useGameStore((s) => s.lordLevels[id]);
  const xp = useGameStore((s) => s.lordXp[id] ?? 0);
  const selected = useGameStore((s) => s.deck.lord === id);
  const trainLord = useGameStore((s) => s.trainLord);
  const setLord = useGameStore((s) => s.setLord);
  const b = ALLY_BOSSES[id];
  const owned = lv !== undefined;
  const level = lv ?? 1;
  const st = lordStatsAt(id, level);
  const cost = owned ? lordTrainCost(level, xp) : null;

  const onTrain = () => {
    const r = trainLord(id);
    playSfx(r.ok ? "LEVEL_UP" : "CLICK");
    onResult(r.ok ? `${b.name} Lv.${r.newLevel}` : FAIL_TEXT[r.reason]);
  };
  const onSelect = () => {
    const r = setLord(id);
    playSfx("CLICK");
    if (!r.ok) onResult(FAIL_TEXT[r.reason]);
  };

  return (
    <div className={cx("flex flex-col gap-1.5 rounded-xl border p-2", selected ? "border-amber-400 bg-amber-950/40" : owned ? "border-stone-700 bg-black/45" : "border-stone-800 bg-black/30 opacity-75")}>
      <div className="flex items-center gap-2">
        <Token icon={ALLY_BOSS_ICON[id]} tier="ELITE" locked={!owned} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 text-[13px] font-black text-amber-100">
            {b.name}
            {b.flying ? <span className="rounded bg-sky-900/70 px-1 text-[9px] font-bold text-sky-200">비행</span> : null}
          </p>
          <p className="font-mono text-[10px] text-ash">
            {owned ? `Lv.${level}/${LORD_MAX_LEVEL}` : "미해금"} · HP {st.hp} · ATK {st.atk}
          </p>
          {owned ? <XpBar lv={level} xp={xp} max={LORD_MAX_LEVEL} /> : null}
        </div>
      </div>
      <p className="text-[10.5px] leading-snug text-stone-300">{b.description}</p>
      <div className="flex flex-col gap-1">
        {b.skills.map((sk) => (
          <p key={sk.id} className="rounded-md border border-violet-900/60 bg-violet-950/30 px-1.5 py-1 text-[10px] leading-snug text-violet-100">
            <span className="font-black">{SKILLS[sk.id].name}</span> <span className="font-mono text-violet-300/80">({Math.round(shownSec(sk.cooldownSec))}초)</span> · {SKILLS[sk.id].description}
          </p>
        ))}
      </div>
      {owned ? (
        <div className="mt-auto flex gap-1">
          <GameButton variant={selected ? "secondary" : "primary"} disabled={selected} className="h-10 flex-1 text-[11px]" onClick={onSelect}>
            {selected ? (
              <>
                <Check className="size-3.5" /> 출전 중
              </>
            ) : (
              "출전"
            )}
          </GameButton>
          <GoldButton cost={cost} label="훈련" onClick={onTrain} className="flex-1" />
        </div>
      ) : (
        <div className="mt-auto flex h-10 items-center justify-center gap-1 rounded-lg border border-stone-800 bg-black/50 text-[10.5px] font-bold text-red-300/80">
          <Lock className="size-3" /> {unlockText(b.unlock)}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 씬                                                                    */
/* ------------------------------------------------------------------ */

const TAB_HELP: Record<Tab, string> = {
  MONSTER: "덱에 넣은 몬스터 6종만 전투에서 소환할 수 있습니다. 소환해서 싸운 몬스터가 경험치를 얻고, Lv.10에 진화 분기를 고릅니다.",
  TRAP: "함정은 2종까지 덱에 넣습니다. 마력석과 골드로 강화합니다.",
  LORD: "군주 1명이 출전합니다. 전투 중 빈 바닥을 탭해 이동시키고, 스킬 2개를 직접 사용하세요.",
};

/** 군단 — 덱 편성 & 성장 */
export function BarracksScene() {
  const changeScene = useGameStore((s) => s.changeScene);
  const selectedStage = useGameStore((s) => s.selectedStage);
  const [tab, setTab] = useState<Tab>("MONSTER");
  const [sheet, setSheet] = useState<MonsterId | null>(null);
  const toast = useToast();
  const branchReady = useGameStore((s) => MONSTER_IDS.filter((id) => canChooseBranch(s, id)).length);
  const stageText = selectedStage ? stageLabel(selectedStage.difficulty, selectedStage.index) : null;

  return (
    <div className="absolute inset-0 flex flex-col bg-crypt">
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse at 50% 0%, rgb(110 70 30 / 0.3), transparent 55%), linear-gradient(#0e0c10, #0b0a0d)" }}
      />
      <SceneTopBar
        title="군단"
        onBack={() => changeScene("STAGE_SELECT")}
        right={
          <>
            {stageText ? <span className="rounded-md border border-amber-600/50 bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-200">출전 {stageText}</span> : null}
            <CurrencyHud compact />
            <OverlayButtons />
          </>
        }
      />

      <div className="relative flex min-h-0 flex-1 gap-2.5 px-2.5 pt-2 pb-2.5">
        <div className="flex w-[150px] shrink-0 flex-col gap-2">
          <Segmented<Tab>
            value={tab}
            onChange={setTab}
            options={[
              {
                value: "MONSTER",
                label: (
                  <>
                    몬스터
                    {branchReady ? <span className="rounded-full bg-red-500 px-1 font-mono text-[9.5px] leading-[14px] text-white">{branchReady}</span> : null}
                  </>
                ),
              },
              { value: "TRAP", label: "함정" },
              { value: "LORD", label: "군주" },
            ]}
          />
          <p className="px-0.5 text-[10px] leading-snug text-ash">{TAB_HELP[tab]}</p>
          <GameButton
            variant="primary"
            className="mt-auto h-[54px] w-full text-[14px] leading-tight"
            onClick={() => changeScene(selectedStage ? "DEPLOY" : "STAGE_SELECT")}
          >
            {selectedStage ? (
              <>
                <Swords className="size-4" /> {stageText} 출전
              </>
            ) : (
              <>
                스테이지 선택 <ArrowRight className="size-4" />
              </>
            )}
          </GameButton>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <DeckBar onOpenMonster={setSheet} />
          <div className="game-scroll relative min-h-0 flex-1 pr-0.5">
            {tab === "MONSTER" ? (
              <MonsterGrid onOpen={setSheet} />
            ) : tab === "TRAP" ? (
              <div className="grid grid-cols-3 gap-1.5">
                {TRAP_IDS.map((id) => (
                  <TrapCard key={id} id={id} onResult={toast.show} />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {ALLY_BOSS_IDS.map((id) => (
                  <LordCard key={id} id={id} onResult={toast.show} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {sheet ? <MonsterSheet id={sheet} onClose={() => setSheet(null)} onResult={toast.show} /> : null}
      <SceneGuide id="barracks-intro" />

      {toast.node}
    </div>
  );
}
