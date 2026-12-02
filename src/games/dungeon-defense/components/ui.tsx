"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import type { Element } from "../types/game";
import { ELEMENT_EMOJI, ELEMENT_LABEL } from "../engine/describe";
import { tierShort, type UnitTier } from "../engine/fusion";

/* ------------------------------------------------------------------ */
/* 색상 토큰                                                           */
/* ------------------------------------------------------------------ */

export const ELEMENT_STYLE: Record<Element, string> = {
  fire: "bg-orange-500/15 text-orange-300 ring-orange-500/40",
  water: "bg-sky-500/15 text-sky-300 ring-sky-500/40",
  lightning: "bg-yellow-400/15 text-yellow-200 ring-yellow-400/40",
  poison: "bg-lime-500/15 text-lime-300 ring-lime-500/40",
  dark: "bg-violet-500/15 text-violet-300 ring-violet-500/40",
  physical: "bg-zinc-400/15 text-zinc-200 ring-zinc-400/40",
};

export const TIER_STYLE: Record<string, string> = {
  "1": "bg-zinc-700 text-zinc-100",
  "2": "bg-sky-600 text-white",
  "3": "bg-violet-600 text-white",
  awakened: "bg-fuchsia-600 text-white",
  legendary: "bg-gradient-to-r from-amber-400 to-orange-500 text-zinc-950",
};

export function ElementBadge({ element, label }: { element: Element; label?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium ring-1 ${ELEMENT_STYLE[element]}`}
    >
      {ELEMENT_EMOJI[element]} {label ?? ELEMENT_LABEL[element]}
    </span>
  );
}

export function TierBadge({ tier }: { tier: UnitTier }) {
  return (
    <span className={`rounded-md px-1.5 py-0.5 text-xs font-bold ${TIER_STYLE[String(tier)]}`}>
      {tierShort(tier)}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* 모달                                                                */
/* ------------------------------------------------------------------ */

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-zinc-700 bg-zinc-900 shadow-2xl sm:rounded-2xl ${
          wide ? "sm:max-w-5xl" : "sm:max-w-xl"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <h2 className="font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            aria-label="닫기"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}
