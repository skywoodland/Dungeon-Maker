"use client";

import { ArrowRight, ChevronsUp, Coins, Crown, Gem, Hourglass, Lock, Sparkles } from "lucide-react";
import { Fragment, useState } from "react";

import {
  TRAP_MAX_LEVEL,
  maxUnitLevel,
  MONSTERS,
  MONSTER_IDS,
  TRAPS,
  TRAP_IDS,
  UNLOCK_LEVEL,
  monsterStatsAt,
  nextEvolution,
  trapStatsAt,
  trapUpgradeCost,
  unitUpgradeCost,
  type UpgradeCost,
} from "@/data/balance";
import { trapLevelCap, trapUpgradeBlock, unitUpgradeBlock, type UpgradeBlock } from "@/data/progression";
import { playSfx } from "@/engine/sound";
import { useGameStore, type ActionFailReason, type UnlockNotice } from "@/store/useGameStore";
import type { MonsterId, TrapCategory, TrapId } from "@/types/game";

import { MONSTER_ICON, TRAP_ICON, Token } from "../ui/EntityIcon";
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
import { TRAP_CATEGORY_DESC, TRAP_CATEGORY_LABEL, ZONE_LABEL, unlockText } from "../ui/labels";

type Tab = "UNIT" | "TRAP";

/** 5개 계보: 일반 → 고급 → 희귀 */
const LINEAGES: MonsterId[][] = MONSTER_IDS.filter((id) => MONSTERS[id].tier === "COMMON").map((root) => {
  const chain: MonsterId[] = [root];
  let cur: MonsterId | undefined = nextEvolution(root);
  while (cur) {
    chain.push(cur);
    cur = nextEvolution(cur);
  }
  return chain;
});
const ELITES = MONSTER_IDS.filter((id) => MONSTERS[id].tier === "ELITE");
const TRAP_GROUPS: TrapCategory[] = ["TURRET", "AMBUSH", "INSTALL"];

const FAIL_TEXT: Record<ActionFailReason, string> = {
  LOCKED: "아직 해금되지 않았습니다",
  MAX_LEVEL: "최대 레벨입니다",
  TIER_BALANCE: "같은 등급의 다른 유닛을 먼저 같은 레벨로 올려야 합니다",
  TRAP_CAP: "함정 강화 한도입니다 — 새 함정을 해금하면 한도가 1 오릅니다",
  NOT_ENOUGH_GOLD: "골드가 부족합니다",
  NOT_ENOUGH_MAGIC_STONE: "마력석이 부족합니다",
  NO_STAGE: "스테이지를 먼저 선택하세요",
  STAGE_LOCKED: "잠긴 스테이지입니다",
  NOT_CLEARED: "클리어하지 않은 스테이지입니다",
};

/** 강화 막힘 사유 한 줄 */
function blockText(b: UpgradeBlock | null): string | null {
  if (!b) return null;
  if (b.reason === "TIER_BALANCE") {
    const names = b.laggards.map((k) => (k in MONSTERS ? MONSTERS[k as MonsterId].name : TRAPS[k as TrapId].name));
    return `${names.slice(0, 3).join("·")}${names.length > 3 ? ` 외 ${names.length - 3}` : ""} 을(를) Lv.${b.targetLevel}로 먼저 강화`;
  }
  if (b.reason === "TRAP_CAP") return `강화 한도 Lv.${b.cap} — 다음 함정 해금 시 +1`;
  return null;
}

/** 지금 바로 강화할 수 있는지 (배지용) */
function useCanUpgradeUnit(id: MonsterId): boolean {
  return useGameStore((s) => {
    const lv = s.unitLevels[id];
    if (lv === undefined || unitUpgradeBlock(s.unitLevels, id)) return false;
    const c = unitUpgradeCost(MONSTERS[id].tier, lv);
    return !!c && s.gold >= c.gold && s.magicStone >= c.magicStone;
  });
}

function canUpgradeCount(kind: Tab) {
  const s = useGameStore.getState();
  if (kind === "UNIT") {
    return MONSTER_IDS.filter((id) => {
      const lv = s.unitLevels[id];
      if (lv === undefined || unitUpgradeBlock(s.unitLevels, id)) return false;
      const c = unitUpgradeCost(MONSTERS[id].tier, lv);
      return !!c && s.gold >= c.gold && s.magicStone >= c.magicStone;
    }).length;
  }
  return TRAP_IDS.filter((id) => {
    const lv = s.trapLevels[id];
    if (lv === undefined || trapUpgradeBlock(s.trapLevels, id)) return false;
    const c = trapUpgradeCost(lv);
    return !!c && s.gold >= c.gold && s.magicStone >= c.magicStone;
  }).length;
}

function TabLabel({ text, count }: { text: string; count: number }) {
  return (
    <>
      {text}
      {count > 0 ? <span className="rounded-full bg-red-500 px-1 font-mono text-[9.5px] leading-[14px] text-white">{count}</span> : null}
    </>
  );
}

function noticeText(n: UnlockNotice): string {
  if (n.kind === "MONSTER") return `${MONSTERS[n.id].name} 해금!`;
  if (n.kind === "AWAKENING") return `${MONSTERS[n.id].name} 각성!`;
  if (n.kind === "TRAP") return `${TRAPS[n.id].name} 해금!`;
  return "새 스테이지 개방!";
}

/** BARRACKS — 강화 & 해금 트리 (DEPLOY 와 양방향) */
export function BarracksScene() {
  const changeScene = useGameStore((s) => s.changeScene);
  const selectedStage = useGameStore((s) => s.selectedStage);
  const [tab, setTab] = useState<Tab>("UNIT");
  const [unitSheet, setUnitSheet] = useState<MonsterId | null>(null);
  const toast = useToast();
  // 재화 / 레벨이 바뀌면 다시 계산되도록 구독
  useGameStore((s) => `${s.gold}|${s.magicStone}|${JSON.stringify(s.unitLevels)}|${JSON.stringify(s.trapLevels)}`);
  const unitCount = canUpgradeCount("UNIT");
  const trapCount = canUpgradeCount("TRAP");

  const stageText = selectedStage
    ? `${selectedStage.difficulty === "ADVANCED" ? "고급 " : ""}${Math.ceil(selectedStage.index / 10)}-${((selectedStage.index - 1) % 10) + 1}`
    : null;

  return (
    <div className="absolute inset-0 flex flex-col bg-crypt">
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: "radial-gradient(ellipse at 50% 0%, rgb(110 70 30 / 0.3), transparent 55%), linear-gradient(#0e0c10, #0b0a0d)" }}
      />

      <SceneTopBar
        title="병영"
        onBack={() => changeScene("STAGE_SELECT")}
        right={
          <>
            {stageText ? (
              <span className="rounded-md border border-amber-600/50 bg-amber-950/60 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                출전 {stageText}
              </span>
            ) : null}
            <CurrencyHud compact />
            <OverlayButtons />
          </>
        }
      />

      <div className="relative flex min-h-0 flex-1 gap-2.5 px-2.5 pt-2 pb-2.5">
        {/* 왼쪽: 탭 + 출전 버튼 */}
        <div className="flex w-[150px] shrink-0 flex-col gap-2">
          <Segmented<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { value: "UNIT", label: <TabLabel text="유닛" count={unitCount} /> },
              { value: "TRAP", label: <TabLabel text="함정" count={trapCount} /> },
            ]}
          />
          <p className="px-0.5 text-[10px] leading-snug text-ash">
            {tab === "UNIT"
              ? "하위 유닛을 Lv.10까지 키우면 상위 개체가 새로 해금됩니다. 같은 등급은 가장 낮은 레벨부터 강화합니다."
              : "함정은 해금한 종류 수만큼 강화 한도가 오릅니다. 8종 모두 해금하면 Lv.12까지."}
          </p>
          {selectedStage ? (
            <GameButton variant="primary" className="mt-auto h-[54px] w-full flex-col gap-0 text-[14px] leading-tight" onClick={() => changeScene("DEPLOY")}>
              <span className="flex items-center gap-1">
                {stageText} 배치로 <ArrowRight className="size-4" />
              </span>
            </GameButton>
          ) : (
            <GameButton variant="primary" className="mt-auto h-[54px] w-full text-[14px]" onClick={() => changeScene("STAGE_SELECT")}>
              스테이지 선택 <ArrowRight className="size-4" />
            </GameButton>
          )}
        </div>

        <div className="game-scroll relative min-w-0 flex-1 pr-0.5">
          {tab === "UNIT" ? <UnitTree onOpen={setUnitSheet} /> : <TrapList onResult={toast.show} />}
        </div>
      </div>

      {unitSheet ? <UnitSheet id={unitSheet} onClose={() => setUnitSheet(null)} onResult={toast.show} /> : null}
      {toast.node}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 유닛 해금 트리                                                         */
/* ------------------------------------------------------------------ */

function UnitNode({ id, onOpen }: { id: MonsterId; onOpen: (id: MonsterId) => void }) {
  const lv = useGameStore((s) => s.unitLevels[id]);
  const m = MONSTERS[id];
  const owned = lv !== undefined;
  const t = TIER_STYLE[m.tier];
  const can = useCanUpgradeUnit(id);
  return (
    <button type="button" onClick={() => onOpen(id)} className="flex w-[74px] shrink-0 flex-col items-center gap-0.5 active:scale-95">
      <div className="relative">
        <Token icon={MONSTER_ICON[id]} tier={m.tier} locked={!owned} />
        {can ? <span className="absolute -top-1 -right-1 size-3 animate-pulse rounded-full border-2 border-black bg-red-500" aria-label="강화 가능" /> : null}
        {owned ? (
          <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full border border-black bg-stone-950 px-1.5 font-mono text-[9.5px] leading-[14px] font-black text-amber-100">
            Lv.{lv}
          </span>
        ) : (
          <Lock className="absolute -right-1 -bottom-1 size-4 rounded-full bg-black p-0.5 text-stone-400" />
        )}
      </div>
      <span className={cx("mt-1 w-full truncate text-center text-[10px] font-bold", owned ? t.text : "text-stone-500")}>{m.name}</span>
    </button>
  );
}

/** 하위 유닛 Lv.10 진행도 연결선 */
function ProgressLink({ from, to }: { from: MonsterId; to: MonsterId }) {
  const lv = useGameStore((s) => s.unitLevels[from]);
  const unlocked = useGameStore((s) => s.unitLevels[to] !== undefined);
  const ratio = unlocked ? 1 : Math.min(1, Math.max(0, ((lv ?? 0) - 1) / (UNLOCK_LEVEL - 1)));
  const toTier = TIER_STYLE[MONSTERS[to].tier];
  return (
    <div className="relative -mx-2 mb-4 flex flex-1 flex-col items-center">
      <span className={cx("mb-0.5 font-mono text-[9.5px] font-bold", unlocked ? toTier.text : "text-ash")}>
        {unlocked ? "해금" : lv === undefined ? "—" : `Lv.${lv}/${UNLOCK_LEVEL}`}
      </span>
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-black/80 shadow-[inset_0_1px_2px_black]">
        <div
          className={cx("h-full rounded-full transition-[width] duration-300", unlocked ? toTier.line : "bg-amber-500")}
          style={{ width: `${ratio * 100}%`, boxShadow: unlocked ? undefined : "0 0 6px rgb(240 162 58 / 0.7)" }}
        />
      </div>
      <ChevronsUp className={cx("absolute top-[18px] -right-1 size-3 rotate-90", unlocked ? toTier.text : "text-stone-600")} />
    </div>
  );
}

function UnitTree({ onOpen }: { onOpen: (id: MonsterId) => void }) {
  const unitLevels = useGameStore((s) => s.unitLevels);
  const awakened = useGameStore((s) => s.awakenedUnits);
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
      {[0, 1].map((k) => (
        <div key={k} className="flex justify-between px-3 text-[9.5px] font-extrabold tracking-widest">
          <span className={TIER_STYLE.COMMON.text}>일반</span>
          <span className={TIER_STYLE.ADVANCED.text}>고급</span>
          <span className={TIER_STYLE.RARE.text}>희귀</span>
        </div>
      ))}
      {LINEAGES.map((chain) => (
        <div key={chain[0]} className="flex items-center rounded-xl border border-stone-800 bg-black/35 px-1.5 pt-2 pb-1.5">
          {chain.map((id, i) => (
            <Fragment key={id}>
              {i > 0 ? <ProgressLink from={chain[i - 1]} to={id} /> : null}
              <UnitNode id={id} onOpen={onOpen} />
            </Fragment>
          ))}
        </div>
      ))}
      </div>

      {/* 정예 */}
      <div className="mt-1 flex items-center gap-2">
        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-amber-600/70" />
        <span className="flex items-center gap-1 text-[11px] font-extrabold tracking-widest text-amber-300">
          <Crown className="size-3.5" /> 정예
        </span>
        <span className="h-px flex-1 bg-gradient-to-l from-transparent to-amber-600/70" />
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {ELITES.map((id) => {
          const m = MONSTERS[id];
          const lv = unitLevels[id];
          const owned = lv !== undefined;
          const isAwake = awakened.includes(id);
          const can = (() => {
            const st = useGameStore.getState();
            if (!owned || unitUpgradeBlock(st.unitLevels, id)) return false;
            const c = unitUpgradeCost("ELITE", lv);
            return !!c && st.gold >= c.gold && st.magicStone >= c.magicStone;
          })();
          return (
            <button
              key={id}
              type="button"
              onClick={() => onOpen(id)}
              className={cx(
                "relative flex flex-col items-center gap-1 rounded-xl border px-1 pt-2 pb-1.5 active:scale-95",
                owned ? "border-amber-500/50 bg-gradient-to-b from-amber-950/60 to-black/60" : "border-stone-800 bg-black/40",
              )}
            >
              <div className="relative">
                <Token icon={MONSTER_ICON[id]} tier="ELITE" locked={!owned} />
                {can ? <span className="absolute -top-1 -right-1 size-3 animate-pulse rounded-full border-2 border-black bg-red-500" aria-label="강화 가능" /> : null}
                {owned ? (
                  <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded-full border border-black bg-stone-950 px-1.5 font-mono text-[9.5px] leading-[14px] font-black text-amber-100">
                    Lv.{lv}
                  </span>
                ) : null}
              </div>
              <span className={cx("mt-0.5 text-[11px] font-extrabold", owned ? "text-amber-200" : "text-stone-500")}>{m.name}</span>
              {owned ? (
                <span
                  className={cx(
                    "flex items-center gap-0.5 rounded-full px-1.5 py-px text-[9.5px] font-black",
                    isAwake ? "bg-gradient-to-r from-amber-400 to-orange-500 text-amber-950 animate-pulse-glow" : "border border-amber-700/60 text-amber-500/70",
                  )}
                >
                  <Sparkles className="size-2.5" />
                  {isAwake ? "각성" : `Lv.${m.awakening?.level ?? UNLOCK_LEVEL} 각성`}
                </span>
              ) : (
                <span className="flex items-center gap-0.5 text-[9.5px] font-bold text-red-300/80">
                  <Lock className="size-2.5" /> {unlockText(m.unlock)}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 강화 비용 버튼                                                         */
/* ------------------------------------------------------------------ */

function UpgradeButton({
  cost,
  block,
  onClick,
  className,
}: {
  cost: UpgradeCost | null;
  block: UpgradeBlock | null;
  onClick: () => void;
  className?: string;
}) {
  const gold = useGameStore((s) => s.gold);
  const magicStone = useGameStore((s) => s.magicStone);
  if (!cost || block?.reason === "MAX_LEVEL") {
    return (
      <GameButton disabled className={cx("h-9 text-[11px]", className)}>
        MAX
      </GameButton>
    );
  }
  const waiting = blockText(block);
  if (waiting) {
    return (
      <GameButton className={cx("h-9 flex-col gap-0 leading-tight opacity-80", className)} onClick={onClick}>
        <span className="flex items-center gap-1 text-[10.5px] text-stone-300">
          <Hourglass className="size-3" /> 강화 대기
        </span>
        <span className="mt-0.5 line-clamp-1 px-1 text-[9.5px] font-bold text-amber-300/90">{waiting}</span>
      </GameButton>
    );
  }
  const lackGold = gold < cost.gold;
  const lackMana = magicStone < cost.magicStone;
  return (
    <GameButton variant={lackGold || lackMana ? "secondary" : "primary"} className={cx("h-9 flex-col gap-0 leading-none", className)} onClick={onClick}>
      <span className="text-[11px]">{lackGold || lackMana ? "재화 부족" : "강화"}</span>
      <span className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px]">
        <span className={cx("flex items-center gap-0.5", lackGold ? "font-black text-red-400" : "text-amber-100")}>
          <Coins className="size-2.5" />
          {fmt(cost.gold)}
        </span>
        <span className={cx("flex items-center gap-0.5", lackMana ? "font-black text-red-400" : "text-violet-200")}>
          <Gem className="size-2.5" />
          {fmt(cost.magicStone)}
        </span>
      </span>
    </GameButton>
  );
}

/* ------------------------------------------------------------------ */
/* 유닛 상세 시트                                                         */
/* ------------------------------------------------------------------ */

function UnitSheet({ id, onClose, onResult }: { id: MonsterId; onClose: () => void; onResult: (t: string) => void }) {
  const lv = useGameStore((s) => s.unitLevels[id]);
  const awakened = useGameStore((s) => s.awakenedUnits.includes(id));
  const upgradeUnit = useGameStore((s) => s.upgradeUnit);
  const m = MONSTERS[id];
  const owned = lv !== undefined;
  const level = lv ?? 1;
  const cur = monsterStatsAt(id, level);
  const maxLv = maxUnitLevel(m.tier);
  const nxt = owned && level < maxLv ? monsterStatsAt(id, level + 1) : null;
  const cost = owned ? unitUpgradeCost(m.tier, level) : null;
  const unitLevels = useGameStore((s) => s.unitLevels);
  const block = owned ? unitUpgradeBlock(unitLevels, id) : null;
  const next = nextEvolution(id);

  const onUpgrade = () => {
    const r = upgradeUnit(id);
    if (!r.ok) {
      playSfx("CLICK");
      return onResult(FAIL_TEXT[r.reason]);
    }
    playSfx("LEVEL_UP");
    if (r.unlocked.length) setTimeout(() => playSfx("UNLOCK"), 450);
    onResult(r.unlocked.length ? `Lv.${r.newLevel} 달성 · ${r.unlocked.map(noticeText).join(" · ")}` : `${m.name} Lv.${r.newLevel}`);
  };

  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-center gap-3">
        <Token icon={MONSTER_ICON[id]} tier={m.tier} size="lg" locked={!owned} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <h3 className="text-lg font-black text-bone">{m.name}</h3>
            <span className={cx("rounded border px-1.5 text-[9.5px] font-black", TIER_STYLE[m.tier].ring, TIER_STYLE[m.tier].text)}>
              {TIER_LABEL[m.tier]}
            </span>
          </div>
          <p className="text-[10.5px] text-ash">
            {ZONE_LABEL[m.zone]} · {m.role} · {owned ? `Lv.${level}/${maxLv}` : "미해금"}
          </p>
        </div>
      </div>
      <p className="mt-2 text-[11.5px] leading-snug text-bone/80">{m.description}</p>

      <div className="mt-2 grid grid-cols-2 gap-1">
        <StatRow label="HP" value={cur.hp} next={nxt?.hp} />
        <StatRow label="ATK" value={cur.atk} next={nxt?.atk} />
        <StatRow label="ASPD" value={m.base.aspd} />
        <StatRow label="이동" value={m.base.moveSpeed} />
      </div>
      <p className="mt-1 font-mono text-[10px] text-ash">
        R {m.radii.footprint}-{m.radii.detect}-{m.radii.attack}-{m.radii.aoe} · {m.blocksGround ? "지상 저지" : "저지 불가"}
        {m.canHitAir ? " · 대공" : ""}
      </p>

      {m.awakening ? (
        <div
          className={cx(
            "mt-2 rounded-lg border px-2 py-1.5 text-[11px]",
            awakened ? "border-amber-400/70 bg-amber-900/40 text-amber-100" : "border-stone-700 bg-black/40 text-ash",
          )}
        >
          <span className="font-black">✦ Lv.{m.awakening.level} 각성{awakened ? " (활성)" : ""}</span> · {m.awakening.description}
        </div>
      ) : null}
      {next && owned ? (
        <p className="mt-2 text-[10.5px] text-emerald-300/90">
          Lv.{UNLOCK_LEVEL} 달성 시 {MONSTERS[next].name} 해금 · 하위 유닛은 소모되지 않습니다
        </p>
      ) : null}

      {owned ? (
        <p className="mt-2 text-[10px] leading-snug text-stone-400">
          같은 {TIER_LABEL[m.tier]} 등급 유닛은 골고루 — 가장 낮은 레벨의 유닛부터 강화할 수 있습니다 (최대 Lv.{maxLv})
        </p>
      ) : null}
      <div className="mt-3">
        {owned ? (
          <UpgradeButton cost={cost} block={block} onClick={onUpgrade} className="h-12 w-full" />
        ) : (
          <div className="flex h-12 items-center justify-center gap-1.5 rounded-lg border border-red-900/60 bg-red-950/30 text-[12px] font-bold text-red-200">
            <Lock className="size-4" /> 해금 조건: {unlockText(m.unlock)}
          </div>
        )}
      </div>
    </BottomSheet>
  );
}

/* ------------------------------------------------------------------ */
/* 함정 강화                                                             */
/* ------------------------------------------------------------------ */

function TrapCard({ id, onResult }: { id: TrapId; onResult: (t: string) => void }) {
  const lv = useGameStore((s) => s.trapLevels[id]);
  const upgradeTrap = useGameStore((s) => s.upgradeTrap);
  const t = TRAPS[id];
  const owned = lv !== undefined;
  const level = lv ?? 1;
  const st = trapStatsAt(id, level);
  const nx = owned && level < TRAP_MAX_LEVEL ? trapStatsAt(id, level + 1) : null;
  const trapLevels = useGameStore((s) => s.trapLevels);
  const block = owned ? trapUpgradeBlock(trapLevels, id) : null;
  const can = useGameStore((s) => {
    if (!owned || block) return false;
    const c = trapUpgradeCost(level);
    return !!c && s.gold >= c.gold && s.magicStone >= c.magicStone;
  });

  const onUpgrade = () => {
    const r = upgradeTrap(id);
    playSfx(r.ok ? "LEVEL_UP" : "CLICK");
    onResult(r.ok ? `${t.name} Lv.${r.newLevel}` : FAIL_TEXT[r.reason]);
  };

  return (
    <div
      className={cx(
        "flex flex-col gap-1.5 rounded-xl border p-2",
        owned ? "border-orange-900/60 bg-gradient-to-b from-stone-900 to-black/60" : "border-stone-800 bg-black/40",
      )}
    >
      <div className="flex items-center gap-2">
        <div className="relative">
          <Token icon={TRAP_ICON[id]} tone="trap" size="sm" locked={!owned} />
          {can ? <span className="absolute -top-1 -right-1 size-2.5 animate-pulse rounded-full border-2 border-black bg-red-500" aria-label="강화 가능" /> : null}
        </div>
        <div className="min-w-0 flex-1">
          <p className={cx("truncate text-[12px] font-extrabold", owned ? "text-bone" : "text-stone-500")}>{t.name}</p>
          <p className="font-mono text-[10px] text-ash">
            {ZONE_LABEL[t.zone]} · {owned ? `Lv.${level}` : "잠김"}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-2 font-mono text-[10px] text-bone/80">
        <span>
          ATK {st.atk}
          {id === "poison-gas" ? "/s" : ""}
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
        <UpgradeButton cost={trapUpgradeCost(level)} block={block} onClick={onUpgrade} className="w-full" />
      ) : (
        <div className="flex h-9 items-center justify-center gap-1 rounded-lg border border-stone-800 bg-black/50 text-[10px] font-bold text-red-300/80">
          <Lock className="size-3" /> {unlockText(t.unlock)}
        </div>
      )}
    </div>
  );
}

function TrapList({ onResult }: { onResult: (t: string) => void }) {
  const cap = useGameStore((s) => trapLevelCap(s.trapLevels));
  const unlocked = useGameStore((s) => TRAP_IDS.filter((k) => s.trapLevels[k] !== undefined).length);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="rounded-lg border border-orange-900/50 bg-orange-950/20 px-2.5 py-1.5 text-[10px] leading-snug text-orange-100/90">
        <span className="font-black text-orange-200">강화 한도 Lv.{cap}</span>
        {unlocked < TRAP_IDS.length ? ` · 해금 함정 ${unlocked}/${TRAP_IDS.length} — 새 함정이 해금될 때마다 한도 +1 (새 함정은 Lv.${cap}로 지급)` : " · 모든 함정 해금 — Lv.12 까지 강화 가능"}
        <br />
        <span className="text-stone-400">함정끼리도 골고루 — 가장 낮은 레벨의 함정부터 강화할 수 있습니다</span>
      </div>
      {TRAP_GROUPS.map((cat) => {
        const ids = TRAP_IDS.filter((id) => TRAPS[id].category === cat);
        return (
          <section key={cat}>
            <div className="mb-1.5 flex items-baseline gap-2">
              <span className="text-[12px] font-extrabold text-orange-200">
                {TRAP_CATEGORY_LABEL[cat]} <span className="font-mono text-ash">{ids.length}</span>
              </span>
              <span className="text-[10px] text-ash">{TRAP_CATEGORY_DESC[cat]}</span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {ids.map((id) => (
                <TrapCard key={id} id={id} onResult={onResult} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
