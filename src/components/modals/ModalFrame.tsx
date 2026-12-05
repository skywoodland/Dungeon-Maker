"use client";

import type { ReactNode } from "react";

import { CloseButton, cx } from "../ui/GameUI";

/** 오버레이 모달 프레임 (v8) — 슬레이트 금속 패널 + 금빛 제목 + 둥근 금 닫기 (씬 이탈 없음) */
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
      <button type="button" aria-label="닫기" className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div className={cx("panel-stone relative flex max-h-full w-full animate-pop-in flex-col rounded-xl", className)}>
        <div className="relative flex h-12 shrink-0 items-center justify-center gap-2 border-b-2 border-black/50 bg-gradient-to-b from-white/5 to-black/30 px-12">
          {icon ? <span className="drop-shadow-[0_1px_0_#000]">{icon}</span> : null}
          <h2 className="ec-gold truncate text-[20px]">{title}</h2>
        </div>
        <CloseButton onClick={onClose} className="absolute -top-2.5 -right-2.5 z-10" />
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-b-xl">{children}</div>
      </div>
    </div>
  );
}
