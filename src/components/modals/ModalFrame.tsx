"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";

import { cx } from "../ui/GameUI";

/** 오버레이 모달 프레임 — 씬 위에 뜨는 돌판 패널 (씬 이탈 없음) */
export function ModalFrame({
  title,
  icon,
  onClose,
  children,
  className,
}: {
  title: ReactNode;
  icon?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center p-3">
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/80 backdrop-blur-[2px]" onClick={onClose} />
      <div className={cx("panel-stone relative flex max-h-full w-full animate-pop-in flex-col overflow-hidden rounded-xl", className)}>
        {/* 장식 상단 */}
        <div className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-amber-900/40 bg-black/40 px-3">
          {icon ? <span className="text-amber-300">{icon}</span> : null}
          <h2 className="flex-1 text-sm font-extrabold tracking-wide text-amber-100">{title}</h2>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="touch-hit flex size-9 items-center justify-center rounded-md border border-stone-600/60 bg-stone-900 text-bone active:scale-95"
          >
            <X className="size-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
