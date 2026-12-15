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
/** 가로 전용 게임: 앱(LPNative)·전체 화면+screen.orientation.lock 으로 실제 가로로 돌린다. 안 되면 조용히 실패(세로 안내 화면이 계속 보임). */
export async function tryLandscapeLock(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const native = (window as unknown as { LPNative?: { orient?: (m: string) => unknown } }).LPNative;
    if (native?.orient) native.orient("landscape");
  } catch {
    /* 네이티브 브리지 없음 */
  }
  try {
    if (!document.fullscreenElement && canFullscreen()) await enterFullscreen();
    const o = screen.orientation as ScreenOrientation & { lock?: (m: string) => Promise<void> };
    if (o?.lock) {
      await o.lock("landscape");
      return true;
    }
  } catch {
    /* 지원 안 함(iOS 등) */
  }
  return false;
}

export function autoFullscreenOnFirstTouch(): () => void {
  if (typeof window === "undefined" || isStandalone() || !canFullscreen()) return () => {};
  if (!window.matchMedia?.("(pointer: coarse)").matches) return () => {};
  const onDown = () => {
    window.removeEventListener("pointerdown", onDown, true);
    void tryLandscapeLock();
  };
  window.addEventListener("pointerdown", onDown, true);
  return () => window.removeEventListener("pointerdown", onDown, true);
}

/** 공유: Web Share API → 실패 시 링크 복사. 결과 문구를 돌려준다. */
export async function shareGame(): Promise<string | null> {
  const url = typeof location !== "undefined" ? location.origin : "https://dungeon-maker-mu.vercel.app";
  const data = { title: "모험가 출입금지", text: "팻말을 무시한 모험가들, 던전 맛 좀 봐라! — 모험가 출입금지", url };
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

/* ───────────── 인앱 브라우저(카카오톡·인스타 등) 탈출 ─────────────
 * 인앱 브라우저에서는 앱 설치·전체 화면이 막혀 있으므로 기본 브라우저로 넘긴다.
 * - 카카오톡: 전용 스킴으로 외부 브라우저 자동 열기 (iOS·Android 공통)
 * - LINE: openExternalBrowser=1 파라미터
 * - Android 기타 인앱: intent:// 로 Chrome 열기
 * - iOS 기타 인앱: 자동 전환이 막혀 있어 'Safari로 열기' 버튼(x-safari-https) + 링크 복사 안내
 */

export type InAppKind = "kakao" | "line" | "android-webview" | "ios-webview";

export function detectInAppBrowser(): InAppKind | null {
  if (typeof navigator === "undefined") return null;
  const ua = navigator.userAgent;
  if (/KAKAOTALK/i.test(ua)) return "kakao";
  if (/\bLine\//i.test(ua)) return "line";
  const known = /Instagram|FBAN|FBAV|FB_IAB|NAVER\(inapp|DaumApps|KAKAOSTORY|everytimeApp|Twitter|Snapchat|Whale\/.*inapp|BAND\//i.test(ua);
  if (/android/i.test(ua)) {
    if (known || /;\s?wv\)/.test(ua)) return "android-webview";
    return null;
  }
  if (isIos()) {
    // iOS 인앱 웹뷰는 UA 에 'Safari/' 토큰이 없다 (Chrome·Firefox 등 정식 브라우저 앱은 CriOS/FxiOS/EdgiOS)
    if (known) return "ios-webview";
    if (!/Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua) && !isStandalone()) return "ios-webview";
  }
  return null;
}

/** 자동으로 외부 브라우저 열기를 시도한다. 시도했으면 true */
export function escapeInAppBrowser(kind: InAppKind): boolean {
  const url = location.href;
  switch (kind) {
    case "kakao":
      location.href = `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`;
      return true;
    case "line": {
      if (new URL(url).searchParams.has("openExternalBrowser")) return false;
      const u = new URL(url);
      u.searchParams.set("openExternalBrowser", "1");
      location.href = u.toString();
      return true;
    }
    case "android-webview": {
      const u = new URL(url);
      location.href = `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`;
      return true;
    }
    case "ios-webview":
      return false;
  }
}

/** iOS: Safari 로 열기 (iOS 17+ 지원, 일부 앱은 차단) — 반드시 사용자 탭에서 호출 */
export function openInSafari() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- 외부 스킴(Safari)으로 이동
  location.href = `x-safari-${location.href}`;
}

/* ───────────── iPhone 홈 화면 추가 안내 (한 번 닫으면 다시 안 띄움) ───────────── */
const IOS_GUIDE_KEY = "dm_ios_install_guide_closed";

export function isIosGuideClosed() {
  try {
    return localStorage.getItem(IOS_GUIDE_KEY) === "1";
  } catch {
    return false;
  }
}

export function closeIosGuide() {
  try {
    localStorage.setItem(IOS_GUIDE_KEY, "1");
  } catch {
    /* 저장 불가 환경 무시 */
  }
}
