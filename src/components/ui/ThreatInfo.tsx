"use client";

/**
 * 출격 전 정보 (v6 상성) — 주요 위협 · 잘 듣는 속성 · 추천 카드.
 * 월드맵 출격 카드(ThreatPanel)와 군단 화면(ThreatStrip · FitBadge)이 같은 계산을 쓴다.
 */

import { useMemo } from "react";

import {
  AIR_ALERT,
  ELEMENT_INFO,
  ELEMENTS,
  affinityMul,
  airShare,
  cardElement,
  cardFit,
  cardHitsAir,
  recommendCards,
  stageThreatWeights,
  stageThreats,
} from "@/data/affinity";
import { ENEMIES, MONSTERS, MONSTER_IDS, TRAPS, TRAP_IDS } from "@/data/balance";
import { useGameStore } from "@/store/useGameStore";
import { cardKey, type CardRef, type Element, type StageDef } from "@/types/game";

import { SpriteToken } from "./SpriteToken";
import { cx } from "./GameUI";

const sprite = (c: CardRef) => (c.kind === "MONSTER" ? MONSTERS[c.id].sprites[0] : c.id);
const nameOf = (c: CardRef) => (c.kind === "MONSTER" ? MONSTERS[c.id].name : TRAPS[c.id].name);

/** 상성 좋음 · 나쁨 기준 (cardFit) */
export const FIT_GOOD = 1.15;
export const FIT_BAD = 0.8;

export interface StageFit {
  stage: StageDef;
  threats: ReturnType<typeof stageThreats>;
  recs: { card: CardRef; fit: number }[];
  recKeys: Set<string>;
  fit: (c: CardRef) => number;
  /** 잘 듣는 속성 (위) · 안 듣는 속성 (아래) */
  good: Element[];
  bad: Element[];
  /** 비행 적이 많은데 덱에 대공 카드가 없음 */
  needAir: boolean;
}

export function useStageFit(stage: StageDef): StageFit {
  const unlockedMonsters = useGameStore((s) => s.unlockedMonsters);
  const unlockedTraps = useGameStore((s) => s.unlockedTraps);
  const deck = useGameStore((s) => s.deck);
  return useMemo(() => {
    const w = stageThreatWeights(stage);
    const owned: CardRef[] = [
      ...MONSTER_IDS.filter((id) => unlockedMonsters.includes(id)).map((id) => ({ kind: "MONSTER" as const, id })),
      ...TRAP_IDS.filter((id) => unlockedTraps.includes(id)).map((id) => ({ kind: "TRAP" as const, id })),
    ];
    const recs = recommendCards(stage, owned, 4);
    const total = [...w.values()].reduce((a, b) => a + b, 0) || 1;
    const elScore = ELEMENTS.map((el) => {
      let v = 0;
      for (const [id, x] of w) v += x * (affinityMul(id, el) - 1);
      return { el, v: v / total };
    }).sort((a, b) => b.v - a.v);
    const fitCache = new Map<string, number>();
    return {
      stage,
      threats: stageThreats(stage, 3),
      recs,
      recKeys: new Set(recs.map((r) => cardKey(r.card))),
      fit: (c: CardRef) => {
        const k = cardKey(c);
        let f = fitCache.get(k);
        if (f === undefined) {
          f = cardFit(c, w);
          fitCache.set(k, f);
        }
        return f;
      },
      good: elScore.filter((x) => x.v >= 0.08).slice(0, 3).map((x) => x.el),
      bad: elScore.filter((x) => x.v <= -0.06).slice(-2).map((x) => x.el),
      needAir: airShare(w) >= AIR_ALERT && !deck.cards.some(cardHitsAir),
    };
  }, [stage, unlockedMonsters, unlockedTraps, deck]);
}

export function ElementText({ el, className }: { el: Element; className?: string }) {
  return (
    <span className={cx("font-extrabold", className)} style={{ color: ELEMENT_INFO[el].color }}>
      {ELEMENT_INFO[el].name}
    </span>
  );
}

function ElementList({ list }: { list: Element[] }) {
  return (
    <>
      {list.map((el, i) => (
        <span key={el}>
          {i ? <span className="text-stone-500"> · </span> : null}
          <ElementText el={el} />
        </span>
      ))}
    </>
  );
}

/** 월드맵 출격 카드 — 위협 3 · 잘 듣는 / 안 듣는 속성 */
export function ThreatPanel({ stage }: { stage: StageDef }) {
  const f = useStageFit(stage);
  return (
    <div className="ec-plank mb-1.5 space-y-0.5 px-1.5 py-1">
      <div className="flex items-center gap-1">
        <span className="ec-text shrink-0 text-[11.5px] text-rose-200">위협</span>
        <div className="flex min-w-0 flex-1 gap-0.5">
          {f.threats.map((t) => {
            const e = ENEMIES[t.enemy];
            return (
              <div key={t.enemy} className="flex min-w-0 flex-1 items-center rounded bg-black/35 pr-0.5">
                <SpriteToken id={e.sprite} size={20} animate={false} />
                <span className="truncate text-[11px] font-bold tracking-tight text-amber-50/90">{e.name}</span>
              </div>
            );
          })}
        </div>
      </div>
      <p className="truncate text-[11.5px] font-semibold text-stone-300">
        잘 듣는 속성 · <ElementList list={f.good} />
      </p>
      {f.bad.length ? (
        <p className="truncate text-[11.5px] font-semibold text-stone-400">
          안 듣는 속성 · <ElementList list={f.bad} />
        </p>
      ) : null}
      {f.needAir ? <p className="text-[11.5px] font-bold text-amber-300">비행 적 — 덱에 대공 카드가 없어요</p> : null}
    </div>
  );
}

/** 월드맵 출격 카드 — 추천 카드 4장 (2x2, 덱에 있으면 초록 테두리) */
export function RecommendPanel({ stage }: { stage: StageDef }) {
  const f = useStageFit(stage);
  const deck = useGameStore((s) => s.deck);
  const inDeck = (c: CardRef) => deck.cards.some((d) => cardKey(d) === cardKey(c));
  return (
    <div className="rounded-md bg-black/45 px-1 pt-0.5 pb-1">
      <p className="ec-text text-[11.5px] text-emerald-200">추천 카드</p>
      <div className="mt-0.5 grid grid-cols-2 gap-0.5">
        {f.recs.map(({ card }) => (
          <div key={cardKey(card)} className={cx("flex min-w-0 items-center rounded pr-0.5", inDeck(card) ? "bg-emerald-900/60 ring-1 ring-emerald-400/80" : "bg-black/40")}>
            <SpriteToken id={sprite(card)} size={20} animate={false} />
            <span className="min-w-0 truncate text-[11px] font-bold tracking-tight text-amber-50/90">{nameOf(card)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** 군단 화면 — 다음 출격 스테이지의 위협 한 줄 + 잘 듣는 속성 */
export function ThreatStrip({ stage, label }: { stage: StageDef; label: string }) {
  const f = useStageFit(stage);
  return (
    <div className="-mx-1.5 shrink-0 border-b-2 border-black/50 bg-black/30 px-1.5 py-1">
      <div className="flex items-center gap-1">
        <span className="ec-text shrink-0 text-[11.5px] text-rose-200">{label} 위협</span>
        <div className="flex min-w-0 flex-1 gap-0.5">
          {f.threats.map((t) => (
            <span key={t.enemy} className="flex min-w-0 items-center rounded bg-black/35 pr-1">
              <SpriteToken id={ENEMIES[t.enemy].sprite} size={20} animate={false} />
              <span className="truncate text-[11px] font-bold text-amber-50/90">{ENEMIES[t.enemy].name}</span>
            </span>
          ))}
        </div>
      </div>
      <p className="truncate text-[11.5px] font-semibold text-stone-300">
        잘 듣는 · <ElementList list={f.good} />
        {f.bad.length ? (
          <>
            <span className="text-stone-500"> / 안 듣는 · </span>
            <ElementList list={f.bad} />
          </>
        ) : null}
        {f.needAir ? <span className="text-amber-300"> / 대공 필요</span> : null}
      </p>
    </div>
  );
}

/** 카드 칸 위 상성 표시 — 추천(초록) · 상성↓(빨강) */
export function FitBadge({ card, f, className }: { card: CardRef; f: StageFit; className?: string }) {
  const k = cardKey(card);
  if (f.recKeys.has(k))
    return <span className={cx("rounded border border-black bg-emerald-500 px-0.5 text-[9.5px] leading-[13px] font-black text-black", className)}>추천</span>;
  if (f.fit(card) < FIT_BAD)
    return <span className={cx("rounded border border-black bg-rose-500 px-0.5 text-[9.5px] leading-[13px] font-black text-black", className)}>상성↓</span>;
  return null;
}

/** 카드 상세 — 속성 · 이번 출격 상성 한 줄 */
export function CardElementLine({ card, f, branch }: { card: CardRef; f: StageFit; branch?: "A" | "B" }) {
  const el = cardElement(card, branch);
  const fit = f.fit(card);
  const tone = fit >= FIT_GOOD ? "text-emerald-300" : fit < FIT_BAD ? "text-rose-300" : "text-stone-300";
  const word = fit >= FIT_GOOD ? "좋음" : fit < FIT_BAD ? "나쁨" : "보통";
  return (
    <p className="text-[12px] font-bold text-stone-300">
      <ElementText el={el} /> 속성 · <span className={tone}>다음 출격 상성 {word} (x{fit.toFixed(2)})</span>
    </p>
  );
}
