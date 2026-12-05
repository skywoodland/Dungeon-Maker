"use client";

/**
 * 공통 게임 UI 프리미티브 — 다크 판타지 모바일 게임 톤
 * (웹앱 카드/대시보드 스타일 금지: 돌판 패널, 금속 테두리, 불씨 하이라이트)
 */

import { BookOpen, Maximize, Minimize, Settings } from "lucide-react";
import {
  useCallback,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";

import { GameIcon, type IconName } from "./GameIcons";
import { canFullscreen, isFullscreen, isStandalone, subscribeFullscreen, toggleFullscreen } from "@/engine/pwa";
import { playSfx } from "@/engine/sound";
import { useGameStore } from "@/store/useGameStore";
import type { Tier } from "@/types/game";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function fmt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/* ------------------------------------------------------------------ */
/* 등급 색상                                                            */
/* ------------------------------------------------------------------ */

export const TIER_ROMAN: Record<Tier, string> = { 1: "Ⅰ", 2: "Ⅱ", 3: "Ⅲ", 4: "Ⅳ" };

export const TIER_STYLE: Record<Tier, { ring: string; text: string; bg: string; glow: string; line: string }> = {
  1: {
    ring: "border-stone-400/60",
    text: "text-stone-300",
    bg: "bg-gradient-to-b from-stone-700/70 to-stone-900",
    glow: "shadow-[0_0_10px_rgb(168_162_158/0.25)]",
    line: "bg-stone-400",
  },
  2: {
    ring: "border-emerald-400/70",
    text: "text-emerald-300",
    bg: "bg-gradient-to-b from-emerald-800/70 to-emerald-950",
    glow: "shadow-[0_0_12px_rgb(52_211_153/0.35)]",
    line: "bg-emerald-400",
  },
  3: {
    ring: "border-sky-400/70",
    text: "text-sky-300",
    bg: "bg-gradient-to-b from-indigo-800/70 to-indigo-950",
    glow: "shadow-[0_0_12px_rgb(56_189_248/0.4)]",
    line: "bg-sky-400",
  },
  4: {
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
  primary: "ec-btn ec-btn-gold",
  secondary: "ec-btn ec-btn-wood",
  ghost: "rounded-lg border border-transparent bg-black/30 text-bone/90 active:bg-black/50",
  danger: "ec-btn ec-btn-red",
  mana: "ec-btn ec-btn-violet",
};

/** 누르는 순간 짧은 탭음 — 진동이 없는 iPhone 에서도 손끝 반응을 준다 */
export function tapFeedback() {
  playSfx("CLICK");
}

export function GameButton({
  variant = "secondary",
  className,
  children,
  disabled,
  silent,
  onPointerDown,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; silent?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      {...rest}
      onPointerDown={(e) => {
        if (!silent && !disabled) tapFeedback();
        onPointerDown?.(e);
      }}
      className={cx(
        "touch-hit inline-flex items-center justify-center gap-1.5 tracking-tight",
        VARIANT[variant],
        disabled && "pointer-events-none opacity-40 grayscale",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function IconButton({
  label,
  children,
  className,
  onPointerDown,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      {...rest}
      onPointerDown={(e) => {
        tapFeedback();
        onPointerDown?.(e);
      }}
      className={cx(
        "touch-hit ec-ring ec-ring-thin flex size-9 items-center justify-center text-amber-100 active:scale-95",
        className,
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* HUD                                                                  */
/* ------------------------------------------------------------------ */

export function CurrencyPill({ kind, value, compact, onPlus }: { kind: "gold" | "mana"; value: number; compact?: boolean; onPlus?: () => void }) {
  const gold = kind === "gold";
  return (
    <div className={cx("ec-pill relative gap-1 pr-1 pl-0", compact ? "h-[21px]" : "")}>
      <span className="-ml-2.5 flex shrink-0 items-center">
        <GameIcon name={gold ? "coin" : "crystal"} size={compact ? 22 : 26} />
      </span>
      <span className={cx("ec-num min-w-[38px] pr-1 text-right text-amber-50 [text-shadow:0_1px_0_black]", compact ? "text-[11px]" : "text-[13px]")}>{fmt(value)}</span>
      {onPlus ? (
        <button type="button" aria-label="더 보기" onClick={onPlus} onPointerDown={tapFeedback} className="ec-plus touch-hit">
          +
        </button>
      ) : null}
    </div>
  );
}

export function CurrencyHud({ compact }: { compact?: boolean }) {
  const gold = useGameStore((s) => s.gold);
  const openOverlay = useGameStore((s) => s.openOverlay);
  return <CurrencyPill kind="gold" value={gold} compact={compact} onPlus={() => openOverlay("TREASURY")} />;
}

/** 코덱스 / 설정 오버레이 버튼 (씬 이탈 없음) */
const noSubscribe = () => () => {};

/** 전체 화면 전환 버튼 — 설치 앱이거나 Fullscreen API 미지원(iPhone Safari)이면 숨김 */
export function FullscreenButton() {
  const supported = useSyncExternalStore(noSubscribe, () => canFullscreen() && !isStandalone(), () => false);
  const on = useSyncExternalStore(subscribeFullscreen, isFullscreen, () => false);
  if (!supported) return null;
  return (
    <IconButton className="touch-hit-down" label={on ? "전체 화면 끄기" : "전체 화면"} onClick={() => void toggleFullscreen()}>
      {on ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
    </IconButton>
  );
}

export function OverlayButtons() {
  const openOverlay = useGameStore((s) => s.openOverlay);
  return (
    <div className="flex items-center gap-1.5">
      <FullscreenButton />
      <IconButton className="touch-hit-down" label="도감" onClick={() => openOverlay("CODEX")}>
        <BookOpen className="size-4" />
      </IconButton>
      <IconButton className="touch-hit-down" label="설정" onClick={() => openOverlay("SETTINGS")}>
        <Settings className="size-4" />
      </IconButton>
    </div>
  );
}

/** 씬 상단 바 — 금테 뒤로 버튼 + 굵은 금빛 제목 + 우측 슬롯 */
export function SceneTopBar({ title, onBack, right }: { title: ReactNode; onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="relative z-10 flex h-12 shrink-0 items-center gap-2 bg-gradient-to-b from-black/80 via-black/45 to-transparent px-2.5">
      {onBack ? <BackButton onClick={onBack} /> : null}
      <div className="ec-gold min-w-0 flex-1 truncate text-[22px] leading-none whitespace-nowrap">{title}</div>
      {right}
    </div>
  );
}

/** 금테 원 + 금빛 화살표 뒤로 버튼 */
export function BackButton({ onClick, label = "뒤로" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" aria-label={label} onPointerDown={tapFeedback} onClick={onClick} className="touch-hit touch-hit-down ec-ring flex size-10 shrink-0 items-center justify-center active:scale-95">
      <GameIcon name="back" size={24} />
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* v8 원형 메뉴 버튼 · 옆 아이콘 · 리본 · 닫기                              */
/* ------------------------------------------------------------------ */

/** 큰 원형 메뉴 (하단 메뉴줄) — 금테 원 안 채색 아이콘 + 아래 테두리 글씨 + 알림 숫자 */
export function RingButton({
  icon,
  label,
  onClick,
  badge,
  size = 52,
  red,
  disabled,
  tag,
}: {
  icon: IconName;
  label: string;
  onClick?: () => void;
  badge?: number | boolean;
  size?: number;
  red?: boolean;
  disabled?: boolean;
  tag?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onPointerDown={() => !disabled && tapFeedback()}
      onClick={onClick}
      className={cx("touch-hit group relative flex flex-col items-center active:scale-95", disabled && "grayscale-[0.85] opacity-70")}
      style={{ width: size + 12 }}
    >
      <span className={cx("ec-ring flex items-center justify-center", red && "ec-ring-red")} style={{ width: size, height: size }}>
        <GameIcon name={disabled ? "lock" : icon} size={size * 0.66} />
      </span>
      {tag ? <span className="ec-text absolute top-0 left-1/2 -translate-x-1/2 rounded bg-gradient-to-b from-[#ffe08a] to-[#c9790f] px-1 text-[8.5px] leading-[13px]">{tag}</span> : null}
      <span className={cx("ec-text relative mt-0.5 text-[12px] leading-none whitespace-nowrap", red && "text-[#ffd0b0]")}>{label}</span>
      {badge ? <span className="ec-badge top-[-2px] right-[4px]">{typeof badge === "number" ? badge : "!"}</span> : null}
    </button>
  );
}

/** 옆 세로줄 작은 아이콘 (일일 임무 · 도감 · 설정) */
export function SideIcon({ icon, label, onClick, badge }: { icon: IconName; label: string; onClick?: () => void; badge?: number | boolean }) {
  return (
    <button type="button" aria-label={label} onPointerDown={tapFeedback} onClick={onClick} className="touch-hit relative flex w-[52px] flex-col items-center active:scale-95">
      <GameIcon name={icon} size={34} />
      <span className="ec-text mt-0.5 text-[10.5px] leading-none whitespace-nowrap">{label}</span>
      {badge ? <span className="ec-badge top-[-4px] right-[6px]">{typeof badge === "number" ? badge : "!"}</span> : null}
    </button>
  );
}

/** 리본 띠 제목 (보라 · 파랑 · 빨강) */
export function Ribbon({ children, color = "violet", className }: { children: ReactNode; color?: "violet" | "teal" | "red" | "gold"; className?: string }) {
  const pal = { violet: ["#c9a2ff", "#7a3ad8", "#3a1280"], teal: ["#9ff0ff", "#1aa0c0", "#0a4a62"], red: ["#ff9a7a", "#c8261a", "#5a0a06"], gold: ["#fff0a8", "#e09a1c", "#7a4306"] }[color];
  return (
    <div className={cx("relative flex h-10 items-center justify-center px-10", className)}>
      <svg viewBox="0 0 300 40" preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <linearGradient id={`rb-${color}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={pal[0]} />
            <stop offset="0.5" stopColor={pal[1]} />
            <stop offset="1" stopColor={pal[2]} />
          </linearGradient>
        </defs>
        <path d="M0 10 L22 10 L22 34 L0 34 L10 22 Z M300 10 L278 10 L278 34 L300 34 L290 22 Z" fill={pal[2]} stroke="#1a0e05" strokeWidth="2" />
        <path d="M18 4 L282 4 L282 32 L18 32 Z" fill={`url(#rb-${color})`} stroke="#1a0e05" strokeWidth="2.5" />
        <path d="M22 8 L278 8" stroke="#fff" strokeOpacity="0.45" strokeWidth="2" />
      </svg>
      <span className="ec-text relative text-[17px] leading-none">{children}</span>
    </div>
  );
}

export function CloseButton({ onClick, className }: { onClick: () => void; className?: string }) {
  return (
    <button type="button" aria-label="닫기" onPointerDown={tapFeedback} onClick={onClick} className={cx("touch-hit ec-close active:scale-95", className)}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
        <path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
      </svg>
    </button>
  );
}

/** 금색 프로그레스 바 */
export function GoldBar({ value, className, label }: { value: number; className?: string; label?: ReactNode }) {
  return (
    <div className={cx("ec-bar", className)}>
      <i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
      {label !== undefined ? <span className="ec-text absolute inset-0 flex items-center justify-center text-[9.5px] leading-none">{label}</span> : null}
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
    <div className={cx("flex rounded-lg border border-[#6b5638]/70 bg-gradient-to-b from-black/80 to-[#1a1522]/80 p-0.5 shadow-[inset_0_2px_5px_rgb(0_0_0/0.9),0_1px_0_rgb(255_255_255/0.06)]", className)}>
      {options.map((o) => (
        <SegmentButton key={o.value} active={o.value === value} disabled={o.disabled} onSelect={() => onChange(o.value)}>
          {o.label}
        </SegmentButton>
      ))}
    </div>
  );
}

function SegmentButton({ active, disabled, onSelect, children }: { active: boolean; disabled?: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={() => {
        if (!disabled && !active) tapFeedback();
      }}
      onClick={onSelect}
      className={cx(
        "touch-hit-y flex min-h-8 flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-bold transition-colors",
        active
          ? "btn-gloss bg-gradient-to-b from-[#ffbe45] via-[#e07a14] to-[#8a3404] text-white [text-shadow:0_1px_0_rgb(100_35_0)] shadow-[inset_0_1px_0_rgb(255_235_190/0.7),0_2px_6px_rgb(0_0_0/0.6)]"
          : "text-ash active:text-bone",
        disabled && "opacity-40",
      )}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* 바텀 시트 / 다이얼로그 (스테이지 720x405 내부 절대 배치)                    */
/* ------------------------------------------------------------------ */

/** 손잡이를 이만큼(가상 px) 끌어내리거나 빠르게 튕기면 시트를 닫는다 */
const SHEET_CLOSE_DRAG = 70;
const SHEET_CLOSE_VELOCITY = 0.6; // 가상 px / ms
const SHEET_CLOSE_MS = 180;

/**
 * 바텀 시트 — 상단 손잡이(드래그 바)를 아래로 끌어 닫는다.
 * - 손잡이 영역은 touch-action: none 이라 내용 스크롤과 겹치지 않는다
 * - 끌기 거리는 뷰포트 transform: scale 을 보정해 가상 px 로 환산
 * - 짧게 끌면 제자리로 복귀, 탭(거의 안 움직임)은 아무 일도 하지 않음
 */
export function BottomSheet({ onClose, children, className }: { onClose: () => void; children: ReactNode; className?: string }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: number; startY: number; scale: number; lastY: number; lastT: number; v: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const [settling, setSettling] = useState(false);
  const [closing, setClosing] = useState(false);

  const close = useCallback(() => {
    if (closing) return;
    setClosing(true);
    setSettling(true);
    setOffset(panelRef.current?.offsetHeight ?? 400);
    setTimeout(onClose, SHEET_CLOSE_MS);
  }, [closing, onClose]);

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (closing || dragRef.current) return;
    const el = panelRef.current;
    if (!el) return;
    const scale = el.getBoundingClientRect().height / (el.offsetHeight || 1) || 1;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { id: e.pointerId, startY: e.clientY, scale, lastY: e.clientY, lastT: performance.now(), v: 0 };
    setSettling(false);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    d.v = (e.clientY - d.lastY) / d.scale / dt;
    d.lastY = e.clientY;
    d.lastT = now;
    const dy = (e.clientY - d.startY) / d.scale;
    // 위로는 살짝만 (고무줄 저항)
    setOffset(dy >= 0 ? dy : dy / 4);
  };
  const onEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    dragRef.current = null;
    const dy = (e.clientY - d.startY) / d.scale;
    if (e.type === "pointerup" && (dy > SHEET_CLOSE_DRAG || (dy > 12 && d.v > SHEET_CLOSE_VELOCITY))) {
      close();
      return;
    }
    setSettling(true);
    setOffset(0);
  };

  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-end">
      <button
        type="button"
        aria-label="닫기"
        className={cx("absolute inset-0 bg-black/60 transition-opacity", closing && "opacity-0")}
        style={{ transitionDuration: `${SHEET_CLOSE_MS}ms` }}
        onClick={close}
      />
      <div
        ref={panelRef}
        className={cx(
          "panel-stone relative flex max-h-[96%] w-[620px] animate-sheet-up flex-col rounded-t-2xl border-b-0",
          settling && "transition-[translate] ease-out",
          className,
        )}
        style={{ translate: `0 ${offset}px`, transitionDuration: settling ? `${SHEET_CLOSE_MS}ms` : undefined }}
      >
        {/* 드래그 바 — 아래로 끌어 닫기 */}
        <div
          data-raw-pointer
          aria-hidden
          className="flex h-5 shrink-0 cursor-grab touch-none items-center justify-center rounded-t-2xl active:cursor-grabbing"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onEnd}
          onPointerCancel={onEnd}
        >
          <div className={cx("h-1 w-10 rounded-full transition-colors", offset > 4 ? "bg-amber-400/80" : "bg-stone-500")} />
        </div>
        <div className="game-scroll min-h-0 flex-1 overflow-y-auto px-4 pb-3">{children}</div>
      </div>
    </div>
  );
}

export function Dialog({ children, onClose, className, title }: { children: ReactNode; onClose?: () => void; className?: string; title?: ReactNode }) {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center px-5">
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className={cx("panel-stone relative w-full max-w-[340px] animate-pop-in p-4", className)}>
        {title ? <p className="ec-gold mb-2 pr-8 text-[20px] leading-none">{title}</p> : null}
        {onClose && title ? <CloseButton onClick={onClose} className="absolute -top-3 -right-3" /> : null}
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 토스트                                                               */
/* ------------------------------------------------------------------ */

export function useToast(position = "top-16") {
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
      className={cx("pointer-events-none absolute left-1/2 z-50 animate-toast", position, " glass-panel px-3 py-2 text-center text-xs font-bold whitespace-nowrap text-amber-50 [text-shadow:0_1px_2px_black]")}
    >
      {toast.text}
    </div>
  ) : null;
  return { show, node };
}

const STAT_ICON: [RegExp, IconName][] = [
  [/^HP|^체력/, "heart"],
  [/^ATK|^공격/, "swords"],
  [/^저지|^방어/, "shield"],
  [/^사거리|^광역/, "expand"],
  [/^공속|^재장전|^발동|^이동/, "flame"],
];

/** 능력치 한 줄 (v8) — 아이콘 + 이름 + 금빛 숫자 */
export function StatRow({ label, value, next, icon }: { label: string; value: ReactNode; next?: ReactNode; icon?: IconName }) {
  const ic = icon ?? STAT_ICON.find(([re]) => re.test(label))?.[1];
  return (
    <div className="flex items-center gap-1.5 rounded-md border border-black/70 bg-gradient-to-b from-[#1a2023] to-[#262e31] px-1.5 py-[3px] shadow-[inset_0_1px_2px_rgb(0_0_0/0.6),0_1px_0_rgb(255_255_255/0.06)]">
      {ic ? <GameIcon name={ic} size={16} /> : null}
      <span className="text-[10.5px] font-bold text-stone-300">{label}</span>
      <span className="ec-num ml-auto text-[12px] text-amber-100">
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
