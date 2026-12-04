"use client";

/**
 * 공통 게임 UI 프리미티브 — 다크 판타지 모바일 게임 톤
 * (웹앱 카드/대시보드 스타일 금지: 돌판 패널, 금속 테두리, 불씨 하이라이트)
 */

import { BookOpen, ChevronLeft, Coins, Gem, Maximize, Minimize, Settings } from "lucide-react";
import {
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

import { canFullscreen, isFullscreen, isStandalone, subscribeFullscreen, toggleFullscreen } from "@/engine/pwa";
import { playSfx } from "@/engine/sound";
import { useGameStore } from "@/store/useGameStore";
import type { UnitTier } from "@/types/game";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function fmt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/* ------------------------------------------------------------------ */
/* 등급 색상                                                            */
/* ------------------------------------------------------------------ */

export const TIER_LABEL: Record<UnitTier, string> = {
  COMMON: "일반",
  ADVANCED: "고급",
  RARE: "희귀",
  ELITE: "정예",
};

export const TIER_STYLE: Record<UnitTier, { ring: string; text: string; bg: string; glow: string; line: string }> = {
  COMMON: {
    ring: "border-stone-400/60",
    text: "text-stone-300",
    bg: "bg-gradient-to-b from-stone-700/70 to-stone-900",
    glow: "shadow-[0_0_10px_rgb(168_162_158/0.25)]",
    line: "bg-stone-400",
  },
  ADVANCED: {
    ring: "border-emerald-400/70",
    text: "text-emerald-300",
    bg: "bg-gradient-to-b from-emerald-800/70 to-emerald-950",
    glow: "shadow-[0_0_12px_rgb(52_211_153/0.35)]",
    line: "bg-emerald-400",
  },
  RARE: {
    ring: "border-sky-400/70",
    text: "text-sky-300",
    bg: "bg-gradient-to-b from-indigo-800/70 to-indigo-950",
    glow: "shadow-[0_0_12px_rgb(56_189_248/0.4)]",
    line: "bg-sky-400",
  },
  ELITE: {
    ring: "border-amber-400/80",
    text: "text-amber-300",
    bg: "bg-gradient-to-b from-amber-800/70 to-red-950",
    glow: "shadow-[0_0_14px_rgb(251_191_36/0.45)]",
    line: "bg-amber-400",
  },
};

/* ------------------------------------------------------------------ */
/* 버튼                                                                 */
/* ------------------------------------------------------------------ */

type Variant = "primary" | "secondary" | "ghost" | "danger" | "mana";

const VARIANT: Record<Variant, string> = {
  primary:
    "border-amber-300/70 bg-gradient-to-b from-amber-500 via-amber-600 to-orange-800 text-amber-50 shadow-[inset_0_1px_0_rgb(255_235_190/0.6),0_3px_0_rgb(80_30_0),0_6px_14px_rgb(0_0_0/0.6)] active:translate-y-[2px] active:shadow-[inset_0_1px_0_rgb(255_235_190/0.6),0_1px_0_rgb(80_30_0)]",
  secondary:
    "border-stone-500/50 bg-gradient-to-b from-stone-700 to-stone-900 text-bone shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_3px_0_rgb(10_10_12),0_6px_12px_rgb(0_0_0/0.5)] active:translate-y-[2px] active:shadow-[inset_0_1px_0_rgb(255_255_255/0.12),0_1px_0_rgb(10_10_12)]",
  ghost: "border-transparent bg-black/30 text-bone/90 active:bg-black/50",
  danger:
    "border-red-400/60 bg-gradient-to-b from-red-700 to-red-950 text-red-50 shadow-[inset_0_1px_0_rgb(255_200_200/0.35),0_3px_0_rgb(40_0_0)] active:translate-y-[2px]",
  mana:
    "border-violet-300/60 bg-gradient-to-b from-violet-600 to-indigo-900 text-violet-50 shadow-[inset_0_1px_0_rgb(220_210_255/0.5),0_3px_0_rgb(20_10_60)] active:translate-y-[2px]",
};

/** 누르는 순간 짧은 탭음 — 진동이 없는 iPhone 에서도 손끝 반응을 준다 */
export function tapFeedback() {
  playSfx("CLICK");
}

/* ------------------------------------------------------------------ */
/* 탭 판정 — click 이 사라져도 손을 떼는 순간 동작                          */
/* ------------------------------------------------------------------ */

/** 손을 뗄 때 버튼 밖으로 이만큼(px)까지 벗어나도 탭으로 인정 */
const TAP_SLOP_PX = 18;
/** pointerup 으로 동작한 직후 뒤따르는 click 을 버리는 시간 */
const GHOST_CLICK_MS = 450;

let ghostClickUntil = 0;
let ghostGuardInstalled = false;

/** pointerup 으로 이미 처리한 탭의 뒤늦은 click 이 (바뀐 화면의) 다른 버튼을 누르지 않게 버린다 */
function swallowGhostClick() {
  ghostClickUntil = performance.now() + GHOST_CLICK_MS;
  if (ghostGuardInstalled || typeof document === "undefined") return;
  ghostGuardInstalled = true;
  document.addEventListener(
    "click",
    (e) => {
      if (performance.now() > ghostClickUntil || e.detail === 0) return; // detail 0 = 키보드(Enter/Space)
      ghostClickUntil = 0;
      e.preventDefault();
      e.stopPropagation();
    },
    true,
  );
}

/**
 * 모바일에서 손가락이 살짝 흔들리거나 페이지의 touchmove 차단 때문에 click 이 발생하지 않는 경우가 있다.
 * 누른 버튼 위(+여백)에서 손을 떼면 그 즉시 onClick 을 실행하고, 뒤따르는 click 은 버린다.
 * 스크롤 등으로 pointercancel 이 오면 탭으로 치지 않는다. 키보드 click 은 그대로 동작.
 */
function useTapHandlers(
  onClick: ((e: ReactMouseEvent<HTMLButtonElement>) => void) | undefined,
  disabled: boolean | undefined,
  handlers: {
    onPointerUp?: (e: ReactPointerEvent<HTMLButtonElement>) => void;
    onPointerCancel?: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  },
) {
  const pressRef = useRef<number | null>(null);
  return {
    onPointerDownTap: (e: ReactPointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      pressRef.current = e.pointerId;
    },
    onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => {
      handlers.onPointerUp?.(e);
      const pressed = pressRef.current === e.pointerId;
      pressRef.current = null;
      if (!pressed || disabled || !onClick || e.defaultPrevented) return;
      const r = e.currentTarget.getBoundingClientRect();
      const inside =
        e.clientX >= r.left - TAP_SLOP_PX && e.clientX <= r.right + TAP_SLOP_PX && e.clientY >= r.top - TAP_SLOP_PX && e.clientY <= r.bottom + TAP_SLOP_PX;
      if (!inside) return;
      swallowGhostClick();
      onClick(e);
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => {
      pressRef.current = null;
      handlers.onPointerCancel?.(e);
    },
    onClick: (e: ReactMouseEvent<HTMLButtonElement>) => {
      if (!disabled) onClick?.(e);
    },
  };
}

export function GameButton({
  variant = "secondary",
  className,
  children,
  disabled,
  silent,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onClick,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; silent?: boolean }) {
  const { onPointerDownTap, ...tap } = useTapHandlers(onClick, disabled, { onPointerUp, onPointerCancel });
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={(e) => {
        if (!silent && !disabled) tapFeedback();
        onPointerDownTap(e);
        onPointerDown?.(e);
      }}
      className={cx(
        "touch-hit inline-flex items-center justify-center gap-1.5 rounded-lg border font-bold tracking-tight transition-[transform,box-shadow,filter] duration-75 active:brightness-110",
        VARIANT[variant],
        disabled && "pointer-events-none opacity-40 grayscale",
        className,
      )}
      {...rest}
      {...tap}
    >
      {children}
    </button>
  );
}

export function IconButton({
  label,
  children,
  className,
  disabled,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onClick,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  const { onPointerDownTap, ...tap } = useTapHandlers(onClick, disabled, { onPointerUp, onPointerCancel });
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onPointerDown={(e) => {
        if (!disabled) tapFeedback();
        onPointerDownTap(e);
        onPointerDown?.(e);
      }}
      className={cx(
        "touch-hit flex size-9 items-center justify-center rounded-lg border border-stone-600/50 bg-gradient-to-b from-stone-800 to-stone-950 text-bone/90 shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_2px_6px_rgb(0_0_0/0.6)] active:scale-95",
        className,
      )}
      {...rest}
      {...tap}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* HUD                                                                  */
/* ------------------------------------------------------------------ */

export function CurrencyPill({ kind, value, compact }: { kind: "gold" | "mana"; value: number; compact?: boolean }) {
  const gold = kind === "gold";
  return (
    <div
      className={cx(
        "flex items-center gap-1 rounded-full border bg-black/55 py-0.5 pr-2.5 pl-1 font-mono font-bold tabular-nums shadow-[inset_0_1px_3px_rgb(0_0_0/0.8)]",
        gold ? "border-amber-500/40 text-amber-200" : "border-violet-400/40 text-violet-200",
        compact ? "pr-2 text-[10px]" : "text-xs",
      )}
    >
      <span
        className={cx(
          "flex size-5 items-center justify-center rounded-full",
          gold ? "bg-gradient-to-b from-amber-300 to-amber-700" : "bg-gradient-to-b from-violet-300 to-indigo-700",
        )}
      >
        {gold ? <Coins className="size-3 text-amber-950" strokeWidth={2.6} /> : <Gem className="size-3 text-indigo-950" strokeWidth={2.6} />}
      </span>
      {fmt(value)}
    </div>
  );
}

export function CurrencyHud({ compact }: { compact?: boolean }) {
  const gold = useGameStore((s) => s.gold);
  const magicStone = useGameStore((s) => s.magicStone);
  return (
    <div className={cx("flex items-center", compact ? "gap-1" : "gap-1.5")}>
      <CurrencyPill kind="gold" value={gold} compact={compact} />
      <CurrencyPill kind="mana" value={magicStone} compact={compact} />
    </div>
  );
}

/** 코덱스 / 설정 오버레이 버튼 (씬 이탈 없음) */
const noSubscribe = () => () => {};

/** 전체 화면 전환 버튼 — 설치 앱이거나 Fullscreen API 미지원(iPhone Safari)이면 숨김 */
export function FullscreenButton() {
  const supported = useSyncExternalStore(noSubscribe, () => canFullscreen() && !isStandalone(), () => false);
  const on = useSyncExternalStore(subscribeFullscreen, isFullscreen, () => false);
  if (!supported) return null;
  return (
    <IconButton label={on ? "전체 화면 끄기" : "전체 화면"} onClick={() => void toggleFullscreen()}>
      {on ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
    </IconButton>
  );
}

export function OverlayButtons() {
  const openOverlay = useGameStore((s) => s.openOverlay);
  return (
    <div className="flex items-center gap-1.5">
      <FullscreenButton />
      <IconButton label="도감" onClick={() => openOverlay("CODEX")}>
        <BookOpen className="size-4" />
      </IconButton>
      <IconButton label="설정" onClick={() => openOverlay("SETTINGS")}>
        <Settings className="size-4" />
      </IconButton>
    </div>
  );
}

/** 씬 상단 바 — 뒤로 + 제목 + 우측 슬롯 */
export function SceneTopBar({ title, onBack, right }: { title: ReactNode; onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="relative z-10 flex h-12 shrink-0 items-center gap-2 border-b border-amber-900/30 bg-gradient-to-b from-black/80 to-black/30 px-2.5">
      {onBack ? (
        <IconButton label="뒤로" onClick={onBack}>
          <ChevronLeft className="size-5" />
        </IconButton>
      ) : null}
      <div className="min-w-0 flex-1 truncate text-[15px] font-extrabold tracking-tight whitespace-nowrap text-bone">{title}</div>
      {right}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 세그먼트 토글 (씬 내부 전환 — 웹앱 상단 탭 아님)                          */
/* ------------------------------------------------------------------ */

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label: ReactNode; disabled?: boolean }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div className={cx("flex rounded-lg border border-stone-700/70 bg-black/60 p-0.5 shadow-[inset_0_2px_4px_rgb(0_0_0/0.8)]", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            disabled={o.disabled}
            onPointerDown={() => {
              if (!o.disabled && !active) tapFeedback();
            }}
            onClick={() => onChange(o.value)}
            className={cx(
              "touch-hit-y flex min-h-8 flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-bold transition-colors",
              active
                ? "bg-gradient-to-b from-amber-600 to-orange-900 text-amber-50 shadow-[inset_0_1px_0_rgb(255_220_160/0.5)]"
                : "text-ash active:text-bone",
              o.disabled && "opacity-40",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 바텀 시트 / 다이얼로그 (스테이지 720x405 내부 절대 배치)                    */
/* ------------------------------------------------------------------ */

export function BottomSheet({ onClose, children, className }: { onClose: () => void; children: ReactNode; className?: string }) {
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-end">
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div
        className={cx(
          "panel-stone game-scroll relative max-h-[96%] w-[620px] animate-sheet-up overflow-y-auto rounded-t-2xl border-b-0 px-4 pt-2 pb-3",
          className,
        )}
      >
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-stone-600" />
        {children}
      </div>
    </div>
  );
}

export function Dialog({ children, onClose, className }: { children: ReactNode; onClose?: () => void; className?: string }) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center px-5">
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className={cx("panel-stone relative w-full max-w-[340px] animate-pop-in rounded-xl p-4", className)}>{children}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 토스트                                                               */
/* ------------------------------------------------------------------ */

export function useToast() {
  const [toast, setToast] = useState<{ id: number; text: ReactNode } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((text: ReactNode) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), text });
    timer.current = setTimeout(() => setToast(null), 1800);
  }, []);
  const node = toast ? (
    <div
      key={toast.id}
      className="pointer-events-none absolute top-16 left-1/2 z-50 animate-toast rounded-lg border border-amber-400/50 bg-black/85 px-3 py-2 text-center text-xs font-bold whitespace-nowrap text-amber-100 shadow-[0_0_16px_rgb(240_162_58/0.35)]"
    >
      {toast.text}
    </div>
  ) : null;
  return { show, node };
}

export function StatRow({ label, value, next }: { label: string; value: ReactNode; next?: ReactNode }) {
  return (
    <div className="flex items-center justify-between rounded-md bg-black/35 px-2 py-1 text-[11px]">
      <span className="text-ash">{label}</span>
      <span className="font-mono font-bold text-bone tabular-nums">
        {value}
        {next !== undefined ? <span className="ml-1 text-emerald-300">→ {next}</span> : null}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 별점                                                                 */
/* ------------------------------------------------------------------ */

export function Stars({ count, max = 3, size = 12, className }: { count: number; max?: number; size?: number; className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-px", className)} aria-label={`별 ${count}개`}>
      {Array.from({ length: max }, (_, i) => i).map((i) => (
        <svg key={i} viewBox="0 0 24 24" width={size} height={size} aria-hidden>
          <path
            d="M12 2.6l2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5L2.6 9.4l6.5-.8z"
            fill={i < count ? "#fbbf24" : "rgb(41 37 36 / 0.9)"}
            stroke={i < count ? "#b45309" : "#57534e"}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </svg>
      ))}
    </span>
  );
}
