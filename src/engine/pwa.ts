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
  const mq = (q: string) => window.matchMedia?.(q).matches === true;
  return (
    mq("(display-mode: fullscreen)") ||
    mq("(display-mode: standalone)") ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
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

/* ───────────── 전체 화면 (Fullscreen API) ─────────────
 * - Android Chrome · 데스크톱 브라우저: 주소창/탭을 숨기고 게임만 화면 전체에 표시.
 * - iPhone Safari 는 요소 전체 화면을 지원하지 않으므로 '홈 화면에 추가' 안내로 대신한다.
 */

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

export function canFullscreen() {
  if (typeof document === "undefined") return false;
  const el = document.documentElement as FsEl;
  return !!(el.requestFullscreen || el.webkitRequestFullscreen) && (document.fullscreenEnabled ?? true);
}

export function isFullscreen() {
  if (typeof document === "undefined") return false;
  const d = document as FsDoc;
  return !!(d.fullscreenElement || d.webkitFullscreenElement);
}

export function subscribeFullscreen(cb: () => void) {
  document.addEventListener("fullscreenchange", cb);
  document.addEventListener("webkitfullscreenchange", cb);
  return () => {
    document.removeEventListener("fullscreenchange", cb);
    document.removeEventListener("webkitfullscreenchange", cb);
  };
}

async function lockLandscape() {
  const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
  try {
    await o?.lock?.("landscape");
  } catch {
    /* 지원하지 않는 환경 무시 */
  }
}

export async function enterFullscreen() {
  if (isFullscreen() || !canFullscreen()) return;
  const el = document.documentElement as FsEl;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
    else await el.webkitRequestFullscreen?.();
    await lockLandscape();
  } catch {
    /* 사용자가 거부했거나 제스처 밖 호출 */
  }
}

export async function exitFullscreen() {
  if (!isFullscreen()) return;
  const d = document as FsDoc;
  try {
    if (d.exitFullscreen) await d.exitFullscreen();
    else await d.webkitExitFullscreen?.();
  } catch {
    /* 무시 */
  }
}

export function toggleFullscreen() {
  return isFullscreen() ? exitFullscreen() : enterFullscreen();
}

/**
 * 모바일 브라우저(설치 안 된 상태)에서는 첫 터치 때 자동으로 전체 화면에 들어간다.
 * 사용자가 직접 빠져나오면 다시 강제하지 않는다 (다음 접속 때만 다시 시도).
 */
export function autoFullscreenOnFirstTouch(): () => void {
  if (typeof window === "undefined" || isStandalone() || !canFullscreen()) return () => {};
  if (!window.matchMedia?.("(pointer: coarse)").matches) return () => {};
  const onDown = () => {
    window.removeEventListener("pointerdown", onDown, true);
    void enterFullscreen();
  };
  window.addEventListener("pointerdown", onDown, true);
  return () => window.removeEventListener("pointerdown", onDown, true);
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
