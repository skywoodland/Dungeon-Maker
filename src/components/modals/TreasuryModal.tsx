"use client";

/**
 * 보물고 (SPEC §8.6 · §8.7) — 골드를 쓰는 곳.
 * - 외형 상점: 매주 바뀌는 진열 6개. 순수 외형 (능력치 없음)
 * - 내 외형: 산 외형 장착 · 해제
 * - 전리품 전당: 물리친 적의 전리품 진열 → 던전 명성 · 칭호
 */

import { Check, Coins, Lock, Trophy } from "lucide-react";
import { useState } from "react";

import { ENEMIES, MONSTERS, TRAPS } from "@/data/balance";
import { COSMETICS, COSMETIC_MAP, daysToNextShelf, weeklyShelf, type CosmeticDef } from "@/data/cosmetics";
import { FAME_MAX, TROPHIES, fameOf, fameTitle, trophyOpen } from "@/data/trophies";
import { getStage } from "@/data/stages";
import { playSfx } from "@/engine/sound";
import { useGameStore } from "@/store/useGameStore";
import type { MonsterId, TrapId } from "@/types/game";

import { CosmeticPreview } from "../ui/CosmeticPreview";
import { CurrencyHud, GameButton, cx, fmt, useToast } from "../ui/GameUI";
import { GameIcon } from "../ui/GameIcons";
import { ModalFrame } from "./ModalFrame";

type Tab = "SHOP" | "MINE" | "HALL";

const KIND_LABEL: Record<CosmeticDef["kind"], string> = { CORE: "코어", DEATH: "처치 연출", MONSTER: "몬스터", TRAP: "함정" };

function slotName(slot: string): string {
  if (slot === "core") return "던전 코어";
  if (slot === "death") return "처치 연출";
  const id = slot.slice(2);
  return slot.startsWith("m:") ? MONSTERS[id as MonsterId].name : TRAPS[id as TrapId].name;
}

export function TreasuryModal() {
  const closeOverlay = useGameStore((s) => s.closeOverlay);
  const [tab, setTab] = useState<Tab>("SHOP");
  return (
    <ModalFrame title="보물고" icon={<GameIcon name="chest" size={24} />} onClose={closeOverlay} className="h-full max-w-[680px]">
      <div className="flex shrink-0 items-center gap-1 border-b border-amber-900/40 bg-black/30 px-2 py-1.5">
        {(
          [
            ["SHOP", "외형 상점"],
            ["MINE", "내 외형"],
            ["HALL", "전리품 전당"],
          ] as [Tab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cx(
              "h-8 rounded-md px-3 text-[12px] font-extrabold",
              tab === id ? "bg-amber-600/90 text-black" : "border border-stone-700 bg-stone-900/80 text-bone/80",
            )}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto">
          <CurrencyHud compact />
        </span>
      </div>
      <div className="game-scroll min-h-0 flex-1 p-2.5">{tab === "SHOP" ? <Shop /> : tab === "MINE" ? <Mine /> : <Hall />}</div>
    </ModalFrame>
  );
}

function Shop() {
  const gold = useGameStore((s) => s.gold);
  const owned = useGameStore((s) => s.cosmetics);
  const buy = useGameStore((s) => s.buyCosmetic);
  const toast = useToast();
  const shelf = weeklyShelf();
  return (
    <>
      <p className="mb-2 text-[12px] text-ash">
        매주 월요일에 진열이 바뀌어요 · 다음 진열까지 <b className="text-amber-200">{daysToNextShelf()}일</b> · 외형은 능력치에 영향이 없어요
      </p>
      <div className="grid grid-cols-3 gap-2">
        {shelf.map((c) => {
          const have = owned.includes(c.id);
          return (
            <div key={c.id} className={cx("flex flex-col items-center rounded-lg border p-2 text-center", have ? "border-emerald-700/60 bg-emerald-950/30" : "border-amber-800/50 bg-black/40")}>
              <span className="self-start rounded bg-black/50 px-1 text-[10.5px] font-bold text-amber-300/90">{KIND_LABEL[c.kind]}</span>
              <CosmeticPreview kind="cosmetic" def={c} size={70} />
              <p className="text-[12.5px] font-extrabold text-bone">{c.name}</p>
              <p className="line-clamp-2 min-h-[26px] text-[11px] leading-tight text-ash">{c.kind === "MONSTER" || c.kind === "TRAP" ? `${slotName(c.slot)} · ` : ""}{c.desc}</p>
              {have ? (
                <p className="mt-1.5 flex h-8 items-center gap-1 text-[12px] font-bold text-emerald-300">
                  <Check className="size-3.5" /> 보유 중
                </p>
              ) : (
                <GameButton
                  variant="primary"
                  className="mt-1.5 h-8 w-full text-[12px]"
                  disabled={gold < c.price}
                  onClick={() => {
                    const r = buy(c.id);
                    if (r.ok) {
                      playSfx("UNLOCK");
                      toast.show(`${c.name} 장착!`);
                    } else if (r.reason === "GOLD") toast.show("골드가 부족해요");
                  }}
                >
                  <Coins className="size-3.5" /> {fmt(c.price)}
                </GameButton>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-center text-[11.5px] text-ash/80">
        전체 외형 {COSMETICS.length}종 중 {owned.length}종 보유
      </p>
      {toast.node}
    </>
  );
}

function Mine() {
  const owned = useGameStore((s) => s.cosmetics);
  const equipped = useGameStore((s) => s.equipped);
  const equip = useGameStore((s) => s.equipCosmetic);
  const slots = [...new Set(owned.map((id) => COSMETIC_MAP[id]?.slot).filter(Boolean) as string[])];
  if (!slots.length) return <p className="py-10 text-center text-[12px] text-ash">아직 산 외형이 없어요. 외형 상점에서 이번 주 진열을 확인해 보세요.</p>;
  return (
    <div className="flex flex-col gap-1.5">
      {slots.map((slot) => {
        const mine = owned.map((id) => COSMETIC_MAP[id]).filter((c) => c?.slot === slot);
        const cur = equipped[slot];
        return (
          <div key={slot} className="flex items-center gap-2 rounded-lg border border-stone-700 bg-black/40 p-1.5">
            <p className="w-[78px] shrink-0 text-[12.5px] font-extrabold text-bone">{slotName(slot)}</p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => equip(slot, undefined)}
                className={cx("flex flex-col items-center rounded-md border p-1", !cur ? "border-amber-400 bg-amber-950/50" : "border-stone-700 bg-stone-950/60")}
              >
                <CosmeticPreview kind="default" slot={slot} size={44} />
                <span className="text-[11px] text-ash">기본</span>
              </button>
              {mine.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => equip(slot, c.id)}
                  className={cx("flex flex-col items-center rounded-md border p-1", cur === c.id ? "border-amber-400 bg-amber-950/50" : "border-stone-700 bg-stone-950/60")}
                >
                  <CosmeticPreview kind="cosmetic" def={c} size={44} />
                  <span className="max-w-[64px] truncate text-[11px] text-bone/90">{c.name}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Hall() {
  const gold = useGameStore((s) => s.gold);
  const owned = useGameStore((s) => s.trophies);
  const records = useGameStore((s) => s.stageRecords);
  const buy = useGameStore((s) => s.buyTrophy);
  const toast = useToast();
  const fame = fameOf(owned);
  const { title, next } = fameTitle(fame);
  return (
    <>
      <div className="mb-2 flex items-center gap-2 rounded-lg border border-amber-700/60 bg-gradient-to-r from-amber-950/60 to-black/40 px-2.5 py-1.5">
        <Trophy className="size-5 text-amber-300" />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-black text-amber-200">{title}</p>
          <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-stone-800">
            <div className="h-full rounded-full bg-gradient-to-r from-amber-600 to-amber-300" style={{ width: `${(fame / FAME_MAX) * 100}%` }} />
          </div>
        </div>
        <p className="text-right text-[12px] leading-tight text-ash">
          던전 명성 <b className="text-amber-200">{fame}</b> / {FAME_MAX}
          <br />
          {next ? `다음 칭호「${next.title}」까지 ${next.min - fame}` : "최고 칭호!"}
        </p>
      </div>
      <p className="mb-2 text-[12px] text-ash">물리친 적의 전리품을 진열해요. 진열품은 타이틀 화면의 대전당에도 걸려요. 전투 능력에는 영향이 없어요.</p>
      <div className="grid grid-cols-5 gap-1.5">
        {TROPHIES.map((t) => {
          const e = ENEMIES[t.id];
          const have = owned.includes(t.id);
          const open = trophyOpen({ stageRecords: records }, t.id);
          const boss = e.cls === "BOSS";
          return (
            <div
              key={t.id}
              className={cx(
                "flex flex-col items-center rounded-lg border p-1 text-center",
                have ? (boss ? "border-amber-400/80 bg-amber-950/40" : "border-amber-700/60 bg-stone-900/70") : "border-stone-800 bg-black/40",
              )}
            >
              <CosmeticPreview kind="trophy" sprite={e.sprite} owned={have} boss={boss} size={52} />
              <p className={cx("w-full truncate text-[11.5px] font-extrabold", have ? "text-amber-100" : "text-bone/70")}>{open || have ? t.name : "???"}</p>
              <p className="text-[10px] text-ash">
                {e.name} · 명성 +{t.fame}
              </p>
              {have ? (
                <p className="mt-0.5 flex h-7 items-center text-[11.5px] font-bold text-emerald-300">
                  <Check className="size-3" /> 진열됨
                </p>
              ) : open ? (
                <GameButton
                  className="mt-0.5 h-7 w-full px-1 text-[12px]"
                  disabled={gold < t.price}
                  onClick={() => {
                    const r = buy(t.id);
                    if (r.ok) {
                      playSfx("UNLOCK");
                      toast.show(`${t.name} 진열!`);
                    } else if (r.reason === "GOLD") toast.show("골드가 부족해요");
                  }}
                >
                  <Coins className="size-3" /> {fmt(t.price)}
                </GameButton>
              ) : (
                <p className="mt-0.5 flex h-7 items-center gap-0.5 text-[10.5px] text-stone-500">
                  <Lock className="size-3" /> {getStage("NORMAL", t.afterStage).label} 클리어
                </p>
              )}
            </div>
          );
        })}
      </div>
      {toast.node}
    </>
  );
}
