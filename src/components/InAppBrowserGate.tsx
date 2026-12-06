"use client";

/**
 * 인앱 브라우저(카카오톡·인스타·네이버 등)로 들어오면 기본 브라우저로 넘긴다.
 * 자동 전환이 되면 사용자는 아무 조작도 필요 없고, 안 되면(iOS 기타 앱) 안내 화면을 보여 준다.
 */

import { Compass, Copy, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";

import { detectInAppBrowser, escapeInAppBrowser, isIos, openInSafari, type InAppKind } from "@/engine/pwa";

export function InAppBrowserGate() {
  const [kind, setKind] = useState<InAppKind | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const k = detectInAppBrowser();
    if (!k) return;
    escapeInAppBrowser(k);
    // 자동 전환이 안 됐거나 원래 창이 남아 있을 때를 위한 안내 (전환 직후 깜빡임 방지로 약간 늦게)
    const t = window.setTimeout(() => setKind(k), k === "ios-webview" ? 0 : 1200);
    return () => window.clearTimeout(t);
  }, []);

  if (!kind) return null;

  const ios = isIos();
  const browser = ios ? "Safari" : "Chrome";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
    } catch {
      window.prompt("아래 주소를 복사해 주세요", location.href);
    }
  };

  return (
    <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/95 p-5 text-center">
      <div className="flex w-full max-w-[360px] flex-col items-center gap-3">
        <Compass className="size-10 text-amber-300" />
        <p className="text-[17px] font-black text-bone">{browser}에서 열어 주세요</p>
        <p className="text-[12.5px] leading-relaxed text-ash">
          {kind === "kakao" || kind === "line" || kind === "android-webview"
            ? `${browser}에서 게임이 열렸다면 이 창은 닫아도 됩니다.`
            : "이 앱 안의 브라우저에서는 전체 화면과 앱 설치가 지원되지 않아요."}
          <br />
          {ios ? "오른쪽 아래(또는 위) ⋯ 메뉴 → 'Safari로 열기'를 눌러도 됩니다." : "오른쪽 위 ⋮ 메뉴 → '다른 브라우저로 열기'를 눌러도 됩니다."}
        </p>
        <button
          type="button"
          onClick={() => (kind === "ios-webview" ? openInSafari() : escapeInAppBrowser(kind))}
          className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-amber-400/70 bg-gradient-to-b from-amber-500 to-amber-700 text-[15px] font-extrabold text-black"
        >
          <ExternalLink className="size-4" /> {browser}로 열기
        </button>
        <button
          type="button"
          onClick={() => void copy()}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-stone-600 bg-stone-900 text-[13px] font-bold text-bone"
        >
          <Copy className="size-4" /> {copied ? `복사했어요 — ${browser} 주소창에 붙여 넣으세요` : "링크 복사"}
        </button>
        <button type="button" onClick={() => setKind(null)} className="mt-1 text-[12.5px] text-stone-500 underline">
          그냥 여기서 할게요
        </button>
      </div>
    </div>
  );
}
