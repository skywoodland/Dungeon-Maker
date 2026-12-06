"use client";

/**
 * LEGION — 군단 (SPEC_V4 §8.2, §7)
 * 왼쪽: 덱 8칸 + 군주. 가운데: 몬스터 / 함정 / 군주 목록. 오른쪽: 상세 (골드 해금 · Ⅳ 갈래 구매 · 덱 넣기/빼기 · 군주 구매).
 * 영구 스탯 강화는 없다 — 골드는 "새로 여는 것"에만 쓴다.
 */

import { Check, ChevronLeft, ChevronRight, Coins, Lock, Minus, Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

import { DECK_MAX, LORDS, LORD_IDS, MONSTERS, MONSTER_IDS, SKILLS, TRAPS, TRAP_IDS } from "@/data/balance";
import { playSfx } from "@/engine/sound";
import { DECK_SLOTS, frontierStage, isCardUnlocked, lordShopOpen, shopOpen, useGameStore } from "@/store/useGameStore";
import { cardBrief } from "@/data/describe";
import { LORD_BARKS, LORD_SKINS, skinFilter } from "@/data/story";
import { cardKey, type Branch, type CardRef, type LordId } from "@/types/game";

import { GameIcon } from "../ui/GameIcons";
import { CurrencyHud, GameButton, Ribbon, SceneTopBar, StatRow, cx, fmt, useToast } from "../ui/GameUI";
import { SceneGuide } from "../ui/GuideCard";
import { ROLE_LABEL, TRAP_KIND_LABEL, ZONE_LABEL, stageLabelS } from "../ui/labels";
import { SpriteToken } from "../ui/SpriteToken";
import { CardElementLine, FitBadge, ThreatStrip, useStageFit, type StageFit } from "../ui/ThreatInfo";
import { getStage } from "@/data/stages";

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
  const deckSlot = useGameStore((s) => s.deckSlot);
  const selectedStage = useGameStore((s) => s.selectedStage);
  const stageRecords = useGameStore((s) => s.stageRecords);
  const startStage = useGameStore((s) => s.startStage);
  // 출격: 직전에 한 난이도(일반/영웅)에서 아직 못 깬 스테이지로 (주간 변형 · 심연 뒤엔 일반)
  const sortieDiff = selectedStage && (!selectedStage.mode || selectedStage.mode === "STORY") ? selectedStage.difficulty : "NORMAL";
  const sortieS = frontierStage({ stageRecords }, sortieDiff);
  const sortieStage = useMemo(() => getStage(sortieDiff, sortieS), [sortieDiff, sortieS]);
  const fit = useStageFit(sortieStage);
  const sortieLabel = `${sortieDiff === "HEROIC" ? "영웅 " : ""}${stageLabelS(sortieS)}`;
  const [tab, setTab] = useState<Tab>("MONSTER");
  const [sel, setSel] = useState<Sel>({ kind: "MONSTER", id: "goblin" });
  const toast = useToast();

  const list: Sel[] =
    tab === "MONSTER"
      ? MONSTER_IDS.map((id) => ({ kind: "MONSTER" as const, id }))
      : tab === "TRAP"
        ? TRAP_IDS.map((id) => ({ kind: "TRAP" as const, id }))
        : LORD_IDS.map((id) => ({ kind: "LORD" as const, id }));
  const pickTab = (t: Tab) => {
    setTab(t);
    setSel(t === "MONSTER" ? { kind: "MONSTER", id: "goblin" } : t === "TRAP" ? { kind: "TRAP", id: "arrow-turret" } : { kind: "LORD", id: deck.lord });
  };

  return (
    <div className="ec-rune-bg absolute inset-0 flex flex-col">
      <SceneTopBar
        title={
          <span className="flex items-baseline gap-2">
            군단
            <span className="ec-text text-[12px]">
              덱 {deckSlot + 1} · {deck.cards.length}/{DECK_MAX}
            </span>
          </span>
        }
        onBack={() => changeScene("WORLD")}
        right={
          <div className="flex items-center gap-1.5">
            <GameButton className="h-9 px-2.5 text-[12px]" onClick={() => changeScene("TALENT")}>
              <GameIcon name="tree" size={18} /> 특성
            </GameButton>
            <GameButton variant="danger" className="h-9 px-3 text-[12.5px]" onClick={() => startStage({ difficulty: sortieDiff, index: sortieS })}>
              <GameIcon name="swords" size={18} /> 출격 {sortieDiff === "HEROIC" ? "영웅 " : ""}
              {stageLabelS(sortieS)}
            </GameButton>
            <CurrencyHud />
          </div>
        }
      />

      <div className="relative flex min-h-0 flex-1 gap-1.5 px-2 pb-1">
        {/* 스포트라이트 */}
        <Showcase sel={sel} />

        {/* 상세 */}
        <div className="panel-stone flex w-[238px] shrink-0 flex-col rounded-xl p-2">
          {sel.kind === "LORD" ? <LordDetail id={sel.id} toast={toast.show} /> : <CardDetail card={sel} toast={toast.show} fit={fit} />}
        </div>

        {/* 보관함 */}
        <div className="panel-stone flex min-w-0 flex-1 flex-col rounded-xl p-1.5 pt-0">
          <div className="-mx-1.5 flex shrink-0 gap-1 border-b-2 border-black/50 bg-black/25 px-1.5 pt-1.5">
            {(
              [
                ["MONSTER", `몬스터`, "skull"],
                ["TRAP", `함정`, "rune"],
                ["LORD", `군주`, "crown"],
              ] as const
            ).map(([v, label, ic]) => (
              <button key={v} type="button" onClick={() => pickTab(v)} className={cx("ec-tab flex flex-1 items-center justify-center gap-1 px-1 whitespace-nowrap", tab === v && "ec-tab-on")}>
                <GameIcon name={ic} size={15} />
                {label}
              </button>
            ))}
          </div>
          {tab !== "LORD" ? <ThreatStrip stage={sortieStage} label={sortieLabel} /> : null}
          <div className="game-scroll mt-1.5 grid flex-1 grid-cols-4 content-start gap-1">
            {list.map((c) => (
              <ListTile key={`${c.kind}:${c.id}`} sel={c} active={sel.kind === c.kind && sel.id === c.id} onClick={() => setSel(c)} fit={fit} />
            ))}
          </div>
        </div>
      </div>

      {/* 덱 — 하단 초상화 줄 */}
      <DeckPanel
        fit={fit}
        onPick={(s) => setSel(s)}
        onSlot={(n) => {
          setSel((cur) => (cur.kind === "LORD" ? { kind: "LORD", id: useGameStore.getState().deck.lord } : cur));
          toast.show(`덱 ${n + 1}로 바꿨어요`);
        }}
      />
      {toast.node}
      <SceneGuide id="w-legion" />
    </div>
  );
}

/** 왼쪽 스포트라이트 — 선택한 유닛을 크게, 빛기둥과 받침대 위에 */
function Showcase({ sel }: { sel: Sel }) {
  const st = useGameStore();
  const lord = sel.kind === "LORD";
  const owned = lord ? st.ownedLords.includes(sel.id) : isCardUnlocked(st, sel);
  const sprite = lord ? sel.id : cardSprite(sel);
  const name = lord ? LORDS[sel.id].name : cardName(sel);
  const sub = lord ? "군주" : sel.kind === "MONSTER" ? ROLE_LABEL[MONSTERS[sel.id].role] : TRAP_KIND_LABEL[TRAPS[sel.id].kind];
  return (
    <div className="relative flex w-[176px] shrink-0 flex-col items-center justify-end overflow-hidden pb-2">
      {/* 빛기둥 */}
      <div className="pointer-events-none absolute inset-x-4 top-0 bottom-10 bg-[radial-gradient(60%_100%_at_50%_100%,rgb(255_236_170/0.45),transparent_70%)]" />
      <div className="pointer-events-none absolute top-0 left-1/2 h-full w-28 -translate-x-1/2 bg-gradient-to-b from-[rgb(255_240_190/0.18)] to-transparent [clip-path:polygon(35%_0,65%_0,100%_100%,0_100%)]" />
      <Ribbon color={lord ? "red" : sel.kind === "TRAP" ? "teal" : "violet"}>{sub}</Ribbon>
      <p className="ec-gold mt-1 text-[21px] leading-none">{owned ? name : "???"}</p>
      <div className="relative mt-auto">
        <div className={cx("animate-ec-bob relative z-10", !owned && "brightness-0 opacity-70")} style={lord ? { filter: skinFilter(st.lordSkin[sel.id]) } : undefined}>
          <SpriteToken id={sprite} size={148} />
        </div>
        {/* 받침대 */}
        <div className="absolute -bottom-1 left-1/2 h-7 w-[130px] -translate-x-1/2 rounded-[50%] border-2 border-black bg-[radial-gradient(ellipse_at_50%_35%,#8a7a5a,#3a3226_70%)] shadow-[inset_0_-3px_0_rgb(0_0_0/0.4),0_0_0_2px_#b08a44,0_6px_10px_rgb(0_0_0/0.6)]" />
      </div>
      {!owned ? (
        <span className="ec-text absolute bottom-12 z-20 flex items-center gap-1 text-[12px]">
          <GameIcon name="lock" size={16} /> 미해금
        </span>
      ) : null}
    </div>
  );
}

/** 끌기로 인정하는 손가락 이동 (화면 px) */
const DRAG_SLOP_PX = 8;

/**
 * 왼쪽 덱 패널 — 프리셋 [1][2][3] + 군주 + 카드 8칸.
 * 카드를 누르면 상세, 끌어서 다른 칸에 놓으면 순서가 바뀐다 (전투 원형 메뉴도 이 순서).
 * 터치 탭 보정(rescueTaps)과 겹치지 않도록 data-raw-pointer 로 포인터를 직접 처리한다.
 */
function DeckPanel({ onPick, onSlot, fit }: { onPick: (s: Sel) => void; onSlot: (slot: number) => void; fit: StageFit }) {
  const deck = useGameStore((s) => s.deck);
  const deckSlot = useGameStore((s) => s.deckSlot);
  const selectDeckSlot = useGameStore((s) => s.selectDeckSlot);
  const moveDeckCard = useGameStore((s) => s.moveDeckCard);
  const panelRef = useRef<HTMLDivElement>(null);
  const press = useRef<{ id: number; from: number; x: number; y: number; dragging: boolean } | null>(null);
  const [drag, setDrag] = useState<{ from: number; over: number | null; x: number; y: number } | null>(null);
  const slots = Array.from({ length: DECK_MAX }, (_, i) => deck.cards[i] ?? null);
  const n = deck.cards.length;

  /** 화면 좌표 → 패널 안 가상 좌표 (스테이지가 transform: scale 로 확대돼 있다) */
  const local = (e: { clientX: number; clientY: number }) => {
    const el = panelRef.current!;
    const r = el.getBoundingClientRect();
    const k = r.width / el.offsetWidth || 1;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  };
  const slotAt = (e: { clientX: number; clientY: number }) => {
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-deck-slot]");
    return hit ? Math.min(Number(hit.dataset.deckSlot), n - 1) : null;
  };

  const onDown = (i: number) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.button > 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    press.current = { id: e.pointerId, from: i, x: e.clientX, y: e.clientY, dragging: false };
  };
  const onMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const pr = press.current;
    if (!pr || pr.id !== e.pointerId) return;
    if (!pr.dragging && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) < DRAG_SLOP_PX) return;
    pr.dragging = true;
    setDrag({ from: pr.from, over: slotAt(e), ...local(e) });
  };
  const onUp = (c: CardRef) => (e: ReactPointerEvent<HTMLButtonElement>) => {
    const pr = press.current;
    press.current = null;
    if (!pr || pr.id !== e.pointerId) return;
    setDrag(null);
    if (!pr.dragging) {
      playSfx("CLICK");
      onPick(c);
      return;
    }
    const to = slotAt(e);
    if (to !== null && to !== pr.from) {
      moveDeckCard(pr.from, to);
      playSfx("CLICK");
    }
  };
  const onCancel = () => {
    press.current = null;
    setDrag(null);
  };
  const dragCard = drag ? deck.cards[drag.from] : null;

  return (
    <div ref={panelRef} data-raw-pointer className="relative z-10 flex h-[66px] shrink-0 items-center gap-2 border-t-2 border-[#b08a44] bg-gradient-to-b from-[#2e3538] to-[#151a1c] px-2.5 shadow-[0_-4px_10px_rgb(0_0_0/0.5)]">
      {/* 프리셋 */}
      <div className="flex flex-col gap-1">
        {Array.from({ length: DECK_SLOTS }, (_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`덱 ${i + 1}`}
            aria-pressed={i === deckSlot}
            onClick={() => {
              if (i === deckSlot) return;
              playSfx("CLICK");
              selectDeckSlot(i);
              onSlot(i);
            }}
            className={cx("ec-btn h-[19px] w-[46px] text-[12px]", i === deckSlot ? "ec-btn-gold" : "ec-btn-dark")}
          >
            덱 {i + 1}
          </button>
        ))}
      </div>
      {/* 군주 */}
      <button type="button" onClick={() => onPick({ kind: "LORD", id: deck.lord })} className="relative flex shrink-0 flex-col items-center">
        <span className="ec-ring ec-ring-red flex size-[54px] items-center justify-center overflow-hidden">
          <SpriteToken id={deck.lord} size={50} animate={false} />
        </span>
        <span className="ec-text absolute -bottom-0.5 rounded bg-red-800 px-1 text-[10.5px] leading-tight ring-1 ring-black">군주</span>
      </button>
      <div className="h-12 w-0.5 shrink-0 bg-gradient-to-b from-transparent via-[#b08a44] to-transparent" />
      {/* 카드 8칸 */}
      <div className="flex min-w-0 flex-1 items-center justify-between gap-1">
        {slots.map((c, i) => {
          const cost = c ? (c.kind === "MONSTER" ? MONSTERS[c.id].cost : TRAPS[c.id].cost) : 0;
          return c ? (
            <button
              key={cardKey(c)}
              type="button"
              data-deck-slot={i}
              onPointerDown={onDown(i)}
              onPointerMove={onMove}
              onPointerUp={onUp(c)}
              onPointerCancel={onCancel}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") onPick(c);
              }}
              style={{ touchAction: "none" }}
              className={cx("relative flex flex-col items-center transition-opacity", drag?.from === i && "opacity-30")}
            >
              <span className={cx("ec-ring ec-ring-thin flex size-[50px] items-center justify-center overflow-hidden", drag?.over === i && drag.from !== i && "ring-[3px] ring-[#ffd34d]")}>
                <SpriteToken id={cardSprite(c)} size={46} animate={false} />
              </span>
              <span className="ec-badge absolute -top-1 -left-1">{i + 1}</span>
              <FitBadge card={c} f={fit} className="absolute -top-1 -right-2" />
              <span className="ec-text absolute -bottom-0.5 rounded-sm bg-violet-800 px-1 text-[10.5px] leading-tight ring-1 ring-black">◆{cost}</span>
            </button>
          ) : (
            <div
              key={`e${i}`}
              data-deck-slot={i}
              className={cx(
                "flex size-[50px] items-center justify-center rounded-full border-2 border-dashed text-[11px] font-bold",
                drag && drag.over === n - 1 && i >= n ? "border-amber-400/70 text-amber-300/80" : "border-stone-600 bg-black/30 text-stone-500",
              )}
            >
              빈 칸
            </div>
          );
        })}
      </div>

      {/* 끌고 있는 카드 */}
      {dragCard && drag ? (
        <div className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 scale-110" style={{ left: drag.x, top: drag.y }}>
          <span className="ec-ring flex size-[54px] items-center justify-center overflow-hidden shadow-[0_6px_16px_rgb(0_0_0/0.8)]">
            <SpriteToken id={cardSprite(dragCard)} size={50} animate={false} />
          </span>
        </div>
      ) : null}
    </div>
  );
}

function ListTile({ sel, active, onClick, fit }: { sel: Sel; active: boolean; onClick: () => void; fit: StageFit }) {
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
    <button type="button" onClick={onClick} className={cx("ec-slot relative flex aspect-square flex-col items-center justify-center p-0.5", active && "ec-slot-on")}>
      <div className={cx(!owned && "brightness-[0.3] grayscale")}>
        <SpriteToken id={sprite} size={42} animate={false} />
      </div>
      <span className="ec-text absolute inset-x-0 bottom-0.5 truncate px-0.5 text-center text-[11px] leading-none">{name}</span>
      {sel.kind !== "LORD" && owned ? <FitBadge card={sel} f={fit} className="absolute top-0.5 left-0.5" /> : null}
      {owned ? (
        inDeck ? (
          <span className="absolute top-0.5 right-0.5 flex size-4 items-center justify-center rounded-full border border-black bg-emerald-500 text-black">
            <Check className="size-3" strokeWidth={3.5} />
          </span>
        ) : null
      ) : open ? (
        <span className="absolute top-0.5 right-0.5 flex items-center gap-0.5 rounded border border-black bg-gradient-to-b from-amber-300 to-amber-600 px-0.5 font-mono text-[10px] font-black text-black">{fmt(price)}</span>
      ) : (
        <span className="absolute top-0.5 right-0.5">
          <GameIcon name="lock" size={14} />
        </span>
      )}
    </button>
  );
}

/** 상세 패널 본문 — 넘치면 손가락으로 위아래 스크롤. 아래에 더 있으면 깜빡이는 화살표 표시 (해금 버튼이 숨어 안 보이던 문제) */
function DetailScroll({ children, resetKey }: { children: ReactNode; resetKey: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  const check = () => {
    const el = ref.current;
    if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 6);
  };
  // 다른 카드를 골랐을 때만 맨 위로 — 매 렌더마다 올리면 스크롤하자마자 다시 튀어 올라갔다
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0;
    check();
  }, [resetKey]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div ref={ref} onScroll={check} className={cx("game-scroll min-h-0 flex-1 touch-pan-y", more && "scroll-fade")}>
        <div>{children}</div>
        {/* 스크롤 영역 안(sticky)에 두어야 이 표시 위에서 손가락을 밀어도 스크롤된다 */}
        {more ? (
          <div className="pointer-events-none sticky bottom-0 z-10 flex h-0 justify-center">
            <button
              type="button"
              aria-label="아래 더 보기"
              onClick={() => ref.current?.scrollBy({ top: ref.current.clientHeight * 0.7, behavior: "smooth" })}
              className="pointer-events-auto absolute bottom-0 animate-bounce rounded-full border border-black bg-amber-400 px-2 text-[11.5px] font-black leading-[16px] text-black shadow"
            >
              ▼ 아래 더 있어요
            </button>
          </div>
        ) : null}
      </div>
    </div>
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
        <span className="rounded bg-violet-800 px-1 text-[10.5px] font-black text-violet-100">Ⅳ{branch}</span>
        <p className="truncate text-[12px] font-extrabold text-bone">{b.name}</p>
      </div>
      <p className="mt-0.5 text-[11px] leading-snug text-bone/70">{b.desc}</p>
      {owned ? (
        <p className="mt-1 text-[11px] font-bold text-violet-200">✓ 해금됨</p>
      ) : (
        <GameButton
          variant="mana"
          className="mt-1 h-7 w-full text-[12px]"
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

function CardDetail({ card, toast, fit }: { card: CardRef; toast: (t: ReactNode) => void; fit: StageFit }) {
  const st = useGameStore();
  const owned = isCardUnlocked(st, card);
  const deckIdx = st.deck.cards.findIndex((c) => cardKey(c) === cardKey(card));
  const inDeck = deckIdx >= 0;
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
      <DetailScroll resetKey={cardKey(card)}>
      <div>
        <div className="min-w-0">
          <p className="ec-gold text-[17px] leading-none">{def.name}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            <span className="rounded bg-stone-800 px-1 text-[11px] font-bold text-ash">{m ? ROLE_LABEL[m.role] : TRAP_KIND_LABEL[t!.kind]}</span>
            <span className="rounded bg-stone-800 px-1 text-[11px] font-bold text-ash">{ZONE_LABEL[def.zone]}</span>
            <span className="rounded bg-violet-950 px-1 text-[11px] font-bold text-violet-200">◆{def.cost} · 지휘 {def.command}</span>
          </div>
        </div>
      </div>
      <p className="mt-1 text-[12px] leading-snug text-bone/75">{def.description}</p>
      <div className="mt-0.5">
        <CardElementLine card={card} f={fit} />
      </div>
      <p className="mt-0.5 text-[11px] leading-snug text-sky-200/80">
        {cardBrief(card).strongVs}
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
      <p className="mt-1 text-[11px] font-bold text-ash">Ⅳ 갈래 · 전투 중 Ⅲ→Ⅳ 때 하나 선택</p>
      <div className="mt-0.5 flex flex-col gap-1 pb-3">
        <BranchBox card={card} branch="A" toast={toast} />
        <BranchBox card={card} branch="B" toast={toast} />
      </div>
      </DetailScroll>
      <div className="mt-1.5 shrink-0">
        {owned ? (
          <div className="flex gap-1">
            {inDeck ? (
              <GameButton className="h-9 w-8 shrink-0 px-0" aria-label="덱에서 앞으로" disabled={deckIdx === 0} onClick={() => st.moveDeckCard(deckIdx, deckIdx - 1)}>
                <ChevronLeft className="size-4" />
              </GameButton>
            ) : null}
            <GameButton variant={inDeck ? "secondary" : "primary"} className="h-9 min-w-0 flex-1 text-[12.5px]" onClick={toggle}>
              {inDeck ? (
                <>
                  <Minus className="size-4" /> {deckIdx + 1}번 · 빼기
                </>
              ) : (
                <>
                  <Plus className="size-4" /> 덱 {st.deckSlot + 1}에 넣기
                </>
              )}
            </GameButton>
            {inDeck ? (
              <GameButton className="h-9 w-8 shrink-0 px-0" aria-label="덱에서 뒤로" disabled={deckIdx === st.deck.cards.length - 1} onClick={() => st.moveDeckCard(deckIdx, deckIdx + 1)}>
                <ChevronRight className="size-4" />
              </GameButton>
            ) : null}
          </div>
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
      <DetailScroll resetKey={id}>
      <div>
        <div className="min-w-0">
          <p className="text-[11px] font-bold text-amber-300">보스 몬스터 · 직접 조작</p>
          <p className="ec-gold text-[17px] leading-none">{l.name}</p>
          <p className="text-[11.5px] text-ash">{l.short}</p>
        </div>
      </div>
      <p className="mt-1 text-[12px] leading-snug text-bone/75">{l.description}</p>
      <div className="mt-1 grid grid-cols-2 gap-0.5">
        <StatRow label="HP" value={l.hp} />
        <StatRow label="ATK" value={l.atk} />
        <StatRow label="이동" value={l.move} />
        <StatRow label={l.block ? "저지" : "사거리"} value={l.block || l.range} />
      </div>
      <div className="mt-1 flex flex-col gap-1 pb-3">
        {l.skills.map((s) => (
          <div key={s.id} className="rounded-md border border-sky-800/60 bg-sky-950/30 p-1.5">
            <p className="text-[12px] font-extrabold text-sky-100">
              {SKILLS[s.id].name} <span className="font-mono text-[11px] text-sky-300/70">대기 {s.cd}초</span>
            </p>
            <p className="text-[11px] leading-snug text-sky-100/70">{SKILLS[s.id].desc}</p>
          </div>
        ))}
        {owned ? (
          <div className="rounded-md border border-stone-700 bg-black/35 p-1.5">
            <p className="text-[11px] font-bold text-ash">외형 (색만 바뀜)</p>
            <div className="mt-1 flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => st.setSkin(id, undefined)}
                className={cx("rounded border px-1.5 py-0.5 text-[11.5px] font-bold", !st.lordSkin[id] ? "border-amber-300 bg-amber-900/60 text-amber-100" : "border-stone-600 text-bone/80")}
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
                    className={cx("flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11.5px] font-bold", on ? "border-amber-300 bg-amber-900/60 text-amber-100" : "border-stone-600 text-bone/80")}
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
        <p className="text-[11px] leading-snug text-ash">쓰러지면 60초 뒤 부활 · 쉬면 체력 회복</p>
      </div>
      </DetailScroll>
      <div className="mt-1.5 shrink-0">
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
