/**
 * 앱 설치(PWA) · 공유 도우미
 * - beforeinstallprompt 이벤트를 잡아 두었다가 설정 화면의 '앱 설치' 버튼에서 띄운다.
 * - iOS Safari 는 설치 프롬프트가 없으므로 안내 문구만 보여 준다.
 */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
let inited = false;

function emit() {
  listeners.forEach((l) => l());
}

export function initPwa() {
  if (inited || typeof window === "undefined") return;
  inited = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    emit();
  });
}

export function subscribeInstall(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function canPromptInstall() {
  return deferred !== null;
}

export function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function isIos() {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const ev = deferred;
  deferred = null;
  emit();
  await ev.prompt();
  const choice = await ev.userChoice.catch(() => ({ outcome: "dismissed" as const }));
  return choice.outcome === "accepted";
}

/** 공유: Web Share API → 실패 시 링크 복사. 결과 문구를 돌려준다. */
export async function shareGame(): Promise<string | null> {
  const url = typeof location !== "undefined" ? location.origin : "https://dungeon-maker-mu.vercel.app";
  const data = { title: "던전 메이커", text: "모험가를 심층으로 유인해 코어를 지켜라! 던전 메이커", url };
  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share(data);
      return null;
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return null;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "링크를 복사했어요";
  } catch {
    return url;
  }
}
