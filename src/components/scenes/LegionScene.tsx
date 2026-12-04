"use client";

/**
 * LEGION — 군단 (SPEC_V4 §8.2, §7)
 * 왼쪽: 덱 8칸 + 군주. 가운데: 몬스터 / 함정 / 군주 목록. 오른쪽: 상세 (골드 해금 · Ⅳ 갈래 구매 · 덱 넣기/빼기 · 군주 구매).
 * 영구 스탯 강화는 없다 — 골드는 "새로 여는 것"에만 쓴다.
 */

import { Check, ChevronLeft, Coins, Crown, Lock, Minus, Plus, Swords } from "lucide-react";
import { useState, type ReactNode } from "react";

import { DECK_MAX, LORDS, LORD_IDS, LORD_TIER_COST, LORD_TIER_STAT, MONSTERS, MONSTER_IDS, SKILLS, TRAPS, TRAP_IDS } from "@/data/balance";
import { playSfx } from "@/engine/sound";
import { isCardUnlocked, lordShopOpen, shopOpen, useGameStore } from "@/store/useGameStore";
import { branchHint, cardBrief } from "@/data/describe";
import { LORD_BARKS, LORD_SKINS, skinFilter } from "@/data/story";
import { cardKey, type Branch, type CardRef, type LordId } from "@/types/game";

import { CurrencyHud, GameButton, IconButton, OverlayButtons, Segmented, StatRow, cx, fmt, useToast } from "../ui/GameUI";
import { SceneGuide } from "../ui/GuideCard";
import { ROLE_LABEL, TRAP_KIND_LABEL, ZONE_LABEL, stageLabelS } from "../ui/labels";
import { SpriteToken } from "../ui/SpriteToken";
import { DungeonBackdrop } from "./DungeonBackdrop";

type Tab = "MONSTER" | "TRAP" | "LORD";
type Sel = CardRef | { kind: "LORD"; id: LordId };

export function cardSprite(c: CardRef): string {
  return c.kind === "MONSTER" ? MONSTERS[c.id].sprites[0] : c.id;
}

export function cardName(c: CardRef): string {
  return c.kind === "MONSTER" ? MONSTERS[c.id].name : TRAPS[c.id].name;
}

export function LegionScene() {
  const changeScene = useGameStore((s) => s.changeScene);
  const deck = useGameStore((s) => s.deck);
  const selectedStage = useGameStore((s) => s.selectedStage);
  const [tab, setTab] = useState<Tab>("MONSTER");
  const [sel, setSel] = useState<Sel>({ kind: "MONSTER", id: "goblin" });
  const toast = useToast();

  const list: Sel[] =
    tab === "MONSTER"
      ? MONSTER_IDS.map((id) => ({ kind: "MONSTER" as const, id }))
      : tab === "TRAP"
        ? TRAP_IDS.map((id) => ({ kind: "TRAP" as const, id }))
        : LORD_IDS.map((id) => ({ kind: "LORD" as const, id }));

  return (
    <div className="absolute inset-0 flex flex-col">
      <DungeonBackdrop intensity={0.3} />
      <div className="relative z-10 flex h-11 shrink-0 items-center gap-2 border-b border-amber-900/30 bg-gradient-to-b from-black/85 to-black/30 px-2.5">
        <IconButton label="월드맵" className="touch-hit-down" onClick={() => changeScene("WORLD")}>
          <ChevronLeft className="size-5" />
        </IconButton>
        <p className="text-[15px] font-extrabold text-bone">군단</p>
        <span className="text-[11px] text-ash">덱 {deck.cards.length}/{DECK_MAX}</span>
        <div className="ml-auto flex items-center gap-1.5">
          <GameButton className="h-8 px-2.5 text-[11.5px]" onClick={() => changeScene("TALENT")}>
            <Crown className="size-3.5" /> 특성
          </GameButton>
          {selectedStage ? (
            <GameButton variant="primary" className="h-8 px-2.5 text-[11.5px]" onClick={() => changeScene("BATTLE")}>
              <Swords className="size-3.5" /> 출격
            </GameButton>
          ) : null}
          <CurrencyHud />
          <OverlayButtons />
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 gap-2 p-2">
        {/* 덱 */}
        <DeckPanel onPick={(s) => setSel(s)} />

        {/* 목록 */}
        <div className="flex min-w-0 flex-1 flex-col rounded-xl border border-stone-800 bg-black/40 p-1.5">
          <Segmented<Tab>
            value={tab}
            onChange={(t) => {
              setTab(t);
              setSel(t === "MONSTER" ? { kind: "MONSTER", id: "goblin" } : t === "TRAP" ? { kind: "TRAP", id: "arrow-turret" } : { kind: "LORD", id: deck.lord });
            }}
            options={[
              { value: "MONSTER", label: `몬스터 ${MONSTER_IDS.length}` },
              { value: "TRAP", label: `함정 ${TRAP_IDS.length}` },
              { value: "LORD", label: `군주 ${LORD_IDS.length}` },
            ]}
          />
          <div className="game-scroll mt-1.5 grid flex-1 grid-cols-4 content-start gap-1.5">
            {list.map((c) => (
              <ListTile key={`${c.kind}:${c.id}`} sel={c} active={sel.kind === c.kind && sel.id === c.id} onClick={() => setSel(c)} />
            ))}
          </div>
        </div>

        {/* 상세 */}
        <div className="panel-stone flex w-[236px] shrink-0 flex-col rounded-xl p-2">
          {sel.kind === "LORD" ? <LordDetail id={sel.id} toast={toast.show} /> : <CardDetail card={sel} toast={toast.show} />}
        </div>
      </div>
      {toast.node}
      <SceneGuide id="w-legion" />
    </div>
  );
}

function DeckPanel({ onPick }: { onPick: (s: Sel) => void }) {
  const deck = useGameStore((s) => s.deck);
  const slots = Array.from({ length: DECK_MAX }, (_, i) => deck.cards[i] ?? null);
  return (
    <div className="flex w-[132px] shrink-0 flex-col gap-1.5 rounded-xl border border-amber-900/40 bg-black/50 p-1.5">
      <button type="button" onClick={() => onPick({ kind: "LORD", id: deck.lord })} className="flex items-center gap-1.5 rounded-lg border border-amber-500/60 bg-gradient-to-r from-amber-950/80 to-black p-1">
        <SpriteToken id={deck.lord} size={36} animate={false} />
        <div className="min-w-0 text-left">
          <p className="text-[9px] font-bold text-amber-300">군주</p>
          <p className="truncate text-[11.5px] font-extrabold text-bone">{LORDS[deck.lord].name}</p>
        </div>
      </button>
      <div className="grid flex-1 grid-cols-2 gap-1">
        {slots.map((c, i) =>
          c ? (
            <button key={cardKey(c)} type="button" onClick={() => onPick(c)} className="flex flex-col items-center justify-center rounded-md border border-stone-600 bg-stone-900/80">
              <SpriteToken id={cardSprite(c)} size={30} animate={false} />
              <span className="w-full truncate px-0.5 text-center text-[9px] font-bold text-bone">{cardName(c)}</span>
            </button>
          ) : (
            <div key={`e${i}`} className="flex items-center justify-center rounded-md border border-dashed border-stone-700 text-[9px] text-stone-600">
              빈 칸
            </div>
          ),
        )}
      </div>
    </div>
  );
}

function ListTile({ sel, active, onClick }: { sel: Sel; active: boolean; onClick: () => void }) {
  const st = useGameStore();
  let owned: boolean;
  let open: boolean;
  let sprite: string;
  let name: string;
  let inDeck = false;
  let price = 0;
  if (sel.kind === "LORD") {
    owned = st.ownedLords.includes(sel.id);
    open = lordShopOpen(st, sel.id);
    sprite = sel.id;
    name = LORDS[sel.id].name;
    inDeck = st.deck.lord === sel.id;
    price = LORDS[sel.id].price;
  } else {
    owned = isCardUnlocked(st, sel);
    const u = sel.kind === "MONSTER" ? MONSTERS[sel.id].unlock : TRAPS[sel.id].unlock;
    open = shopOpen(st, u.afterStage);
    sprite = cardSprite(sel);
    name = cardName(sel);
    inDeck = st.deck.cards.some((c) => cardKey(c) === cardKey(sel));
    price = u.gold;
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "relative flex h-[86px] flex-col items-center justify-center rounded-lg border p-1",
        active ? "border-amber-300 bg-amber-950/60" : "border-stone-700 bg-stone-950/70",
        !owned && "opacity-75",
      )}
    >
      <div className={cx(!owned && "brightness-[0.35] grayscale")}>
        <SpriteToken id={sprite} size={44} animate={false} />
      </div>
      <span className="mt-0.5 w-full truncate text-center text-[10.5px] font-extrabold text-bone">{name}</span>
      {owned ? (
        inDeck ? (
          <span className="absolute top-1 right-1 flex size-4 items-center justify-center rounded-full bg-emerald-500 text-black">
            <Check className="size-3" strokeWidth={3} />
          </span>
        ) : null
      ) : open ? (
        <span className="absolute top-1 right-1 rounded bg-amber-500 px-1 font-mono text-[9px] font-black text-black">{fmt(price)}</span>
      ) : (
        <Lock className="absolute top-1 right-1 size-3.5 text-stone-400" />
      )}
    </button>
  );
}

function BranchBox({ card, branch, toast }: { card: CardRef; branch: Branch; toast: (t: ReactNode) => void }) {
  const owned = useGameStore((s) => (s.branches[cardKey(card)] ?? []).includes(branch));
  const unlocked = useGameStore((s) => isCardUnlocked(s, card));
  const gold = useGameStore((s) => s.gold);
  const buyBranch = useGameStore((s) => s.buyBranch);
  const def = card.kind === "MONSTER" ? MONSTERS[card.id] : TRAPS[card.id];
  const b = def.branches[branch];
  return (
    <div className={cx("rounded-md border p-1.5", owned ? "border-violet-400/70 bg-violet-950/50" : "border-stone-700 bg-black/40")}>
      <div className="flex items-center gap-1">
        <span className="rounded bg-violet-800 px-1 text-[9px] font-black text-violet-100">Ⅳ{branch}</span>
        <p className="truncate text-[11px] font-extrabold text-bone">{b.name}</p>
      </div>
      <p className="mt-0.5 text-[9.5px] leading-snug text-bone/70">{b.desc}</p>
      <p className="text-[9px] font-bold text-emerald-300/80">이럴 때 · {branchHint(b.mods)}</p>
      {owned ? (
        <p className="mt-1 text-[9.5px] font-bold text-violet-200">해금됨 — 전투에서 Ⅲ → Ⅳ 진화 가능</p>
      ) : (
        <GameButton
          variant="mana"
          className="mt-1 h-7 w-full text-[10.5px]"
          disabled={!unlocked || gold < def.branchCost}
          onClick={() => {
            const r = buyBranch(card, branch);
            if (r.ok) {
              playSfx("UNLOCK");
              toast(`${b.name} 해금!`);
            }
          }}
        >
          <Coins className="size-3" /> {fmt(def.branchCost)} 해금
        </GameButton>
      )}
    </div>
  );
}

function CardDetail({ card, toast }: { card: CardRef; toast: (t: ReactNode) => void }) {
  const st = useGameStore();
  const owned = isCardUnlocked(st, card);
  const inDeck = st.deck.cards.some((c) => cardKey(c) === cardKey(card));
  const def = card.kind === "MONSTER" ? MONSTERS[card.id] : TRAPS[card.id];
  const open = shopOpen(st, def.unlock.afterStage);
  const m = card.kind === "MONSTER" ? MONSTERS[card.id] : null;
  const t = card.kind === "TRAP" ? TRAPS[card.id] : null;

  const unlock = () => {
    const r = card.kind === "MONSTER" ? st.unlockMonster(card.id) : st.unlockTrap(card.id);
    if (r.ok) {
      playSfx("UNLOCK");
      toast(`${def.name} 해금!`);
    } else if (r.reason === "GOLD") toast("골드가 부족해요");
  };
  const toggle = () => {
    const r = st.toggleDeckCard(card);
    if (r === "FULL") toast(`덱은 ${DECK_MAX}장까지예요`);
    else if (r === "LAST") toast("덱에 카드가 최소 1장 있어야 해요");
  };

  return (
    <>
      <div className="flex items-center gap-2">
        <div className="flex size-14 shrink-0 items-center justify-center rounded-lg border border-stone-700 bg-stone-950">
          <SpriteToken id={cardSprite(card)} size={52} />
        </div>
        <div className="min-w-0">
          <p className="text-[14px] font-extrabold text-bone">{def.name}</p>
          <div className="mt-0.5 flex flex-wrap gap-1">
            <span className="rounded bg-stone-800 px-1 text-[9.5px] font-bold text-ash">{m ? ROLE_LABEL[m.role] : TRAP_KIND_LABEL[t!.kind]}</span>
            <span className="rounded bg-stone-800 px-1 text-[9.5px] font-bold text-ash">{ZONE_LABEL[def.zone]}</span>
            <span className="rounded bg-violet-950 px-1 text-[9.5px] font-bold text-violet-200">◆{def.cost} · 지휘 {def.command}</span>
          </div>
        </div>
      </div>
      <p className="mt-1 text-[10.5px] leading-snug text-bone/75">{def.description}</p>
      <p className="mt-0.5 text-[9.5px] leading-snug text-sky-200/80">
        {[cardBrief(card).nature, ...cardBrief(card).tags].join(" · ")} — {cardBrief(card).strongVs}
      </p>
      <div className="mt-1 grid grid-cols-2 gap-0.5">
        {m ? (
          <>
            <StatRow label="HP" value={m.hp} />
            <StatRow label="ATK" value={m.atk} />
            <StatRow label={m.block ? "저지" : "사거리"} value={m.block || m.range} />
            <StatRow label="공속" value={m.aspd} />
          </>
        ) : (
          <>
            <StatRow label={t!.hp ? "HP" : "재장전"} value={t!.hp || `${t!.period}s`} />
            <StatRow label="ATK" value={t!.atk} />
            <StatRow label={t!.range ? "사거리" : "광역"} value={t!.range || t!.aoe} />
            <StatRow label={t!.aspd ? "공속" : "발동"} value={t!.aspd || t!.trigger} />
          </>
        )}
      </div>
      <p className="mt-1 text-[9.5px] font-bold text-ash">전투 중 마력 강화 Ⅰ→Ⅱ→Ⅲ (HP·ATK x1.5 · x2.2), Ⅲ에서 Ⅳ로 갈 때 해금한 갈래 중 하나를 골라요:</p>
      <div className="game-scroll mt-0.5 flex min-h-0 flex-1 flex-col gap-1">
        <BranchBox card={card} branch="A" toast={toast} />
        <BranchBox card={card} branch="B" toast={toast} />
      </div>
      <div className="mt-1.5">
        {owned ? (
          <GameButton variant={inDeck ? "secondary" : "primary"} className="h-9 w-full text-[12.5px]" onClick={toggle}>
            {inDeck ? (
              <>
                <Minus className="size-4" /> 덱에서 빼기
              </>
            ) : (
              <>
                <Plus className="size-4" /> 덱에 넣기
              </>
            )}
          </GameButton>
        ) : open ? (
          <GameButton variant="primary" className="h-9 w-full text-[12.5px]" disabled={st.gold < def.unlock.gold} onClick={unlock}>
            <Coins className="size-4" /> {fmt(def.unlock.gold)} 골드로 해금
          </GameButton>
        ) : (
          <GameButton className="h-9 w-full text-[12px]" disabled>
            <Lock className="size-4" /> {stageLabelS(def.unlock.afterStage)} 클리어 후 상점 개방
          </GameButton>
        )}
      </div>
    </>
  );
}

function LordDetail({ id, toast }: { id: LordId; toast: (t: ReactNode) => void }) {
  const st = useGameStore();
  const l = LORDS[id];
  const owned = st.ownedLords.includes(id);
  const open = lordShopOpen(st, id);
  const active = st.deck.lord === id;
  return (
    <>
      <div className="flex items-center gap-2">
        <div className="flex size-16 shrink-0 items-center justify-center rounded-lg border border-amber-700 bg-stone-950" style={{ filter: skinFilter(st.lordSkin[id]) }}>
          <SpriteToken id={id} size={60} />
        </div>
        <div className="min-w-0">
          <p className="text-[9.5px] font-bold text-amber-300">보스 몬스터 · 직접 조작</p>
          <p className="text-[15px] font-extrabold text-bone">{l.name}</p>
          <p className="text-[10px] text-ash">{l.short}</p>
        </div>
      </div>
      <p className="mt-1 text-[10.5px] leading-snug text-bone/75">{l.description}</p>
      <div className="mt-1 grid grid-cols-2 gap-0.5">
        <StatRow label="HP Ⅰ→Ⅳ" value={`${l.hp}→${Math.round(l.hp * LORD_TIER_STAT[4])}`} />
        <StatRow label="ATK Ⅰ→Ⅳ" value={`${l.atk}→${Math.round(l.atk * LORD_TIER_STAT[4])}`} />
        <StatRow label="이동" value={l.move} />
        <StatRow label={l.block ? "저지" : "사거리"} value={l.block || l.range} />
      </div>
      <div className="game-scroll mt-1 flex min-h-0 flex-1 flex-col gap-1">
        {l.skills.map((s) => (
          <div key={s.id} className="rounded-md border border-sky-800/60 bg-sky-950/30 p-1.5">
            <p className="text-[11px] font-extrabold text-sky-100">
              {SKILLS[s.id].name} <span className="font-mono text-[9.5px] text-sky-300/70">대기 {s.cd}초</span>
            </p>
            <p className="text-[9.5px] leading-snug text-sky-100/70">{SKILLS[s.id].desc}</p>
          </div>
        ))}
        {owned ? (
          <div className="rounded-md border border-stone-700 bg-black/35 p-1.5">
            <p className="text-[9.5px] font-bold text-ash">외형 (색만 바뀌어요 · 능력치 없음)</p>
            <div className="mt-1 flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => st.setSkin(id, undefined)}
                className={cx("rounded border px-1.5 py-0.5 text-[10px] font-bold", !st.lordSkin[id] ? "border-amber-300 bg-amber-900/60 text-amber-100" : "border-stone-600 text-bone/80")}
              >
                기본
              </button>
              {LORD_SKINS.map((k) => {
                const has = st.ownedSkins.includes(`${id}:${k.id}`);
                const on = st.lordSkin[id] === k.id;
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => {
                      if (has) return st.setSkin(id, k.id);
                      const r = st.buySkin(id, k.id);
                      if (r.ok) {
                        playSfx("UNLOCK");
                        toast(`${l.name} · ${k.name} 외형!`);
                      } else if (r.reason === "GOLD") toast("골드가 부족해요");
                    }}
                    className={cx("flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold", on ? "border-amber-300 bg-amber-900/60 text-amber-100" : "border-stone-600 text-bone/80")}
                  >
                    <span className="size-2.5 rounded-full bg-amber-500" style={{ filter: k.filter }} />
                    {k.name}
                    {has ? null : <span className="font-mono text-amber-300/80">{fmt(k.price)}G</span>}
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}
        <p className="text-[9.5px] leading-snug text-ash">전투 중 마력으로 Ⅰ→Ⅳ 강화 (Ⅱ·Ⅲ·Ⅳ 마력 {(Object.values(LORD_TIER_COST) as number[]).map((c) => Math.round((c * l.tierCostMul) / 5) * 5).join(" · ")}) · 쓰러지면 60초 뒤 부활 (단계 유지) · 싸우지 않으면 체력 회복</p>
      </div>
      <div className="mt-1.5">
        {owned ? (
          <GameButton variant={active ? "secondary" : "primary"} className="h-9 w-full text-[12.5px]" disabled={active} onClick={() => {
              if (st.setLord(id)) toast(`${l.name} 「${LORD_BARKS[id].pick}」`);
            }}>
            {active ? "출전 중" : "출전시키기"}
          </GameButton>
        ) : open ? (
          <GameButton
            variant="primary"
            className="h-9 w-full text-[12.5px]"
            disabled={st.gold < l.price}
            onClick={() => {
              const r = st.buyLord(id);
              if (r.ok) {
                playSfx("UNLOCK");
                toast(`${l.name} 영입!`);
              }
            }}
          >
            <Coins className="size-4" /> {fmt(l.price)} 골드로 영입
          </GameButton>
        ) : (
          <GameButton className="h-9 w-full text-[12px]" disabled>
            <Lock className="size-4" /> {l.afterChapter}-4 보스 처치 후 구매
          </GameButton>
        )}
      </div>
    </>
  );
}
