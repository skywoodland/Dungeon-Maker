/**
 * Web Audio API 합성 효과음 — 외부 mp3 없이 오실레이터 + 노이즈 버퍼로 즉석 합성한다.
 *
 * - AudioContext 는 사용자 입력 때 생성·resume (모바일 자동재생 정책). 한 번만이 아니라 입력마다 상태를 확인해
 *   iOS 의 "interrupted"(잠금 · 앱 전환 · 알림 · 통화 후) / "suspended" 상태에서 깨운다.
 *   깨워도 살아나지 않으면 컨텍스트를 새로 만든다 (BGM 은 onAudioReset 으로 따라온다).
 * - 설정 모달의 음소거(settings.muted) / 효과음 볼륨(settings.sfxVolume) 과 연동: `syncSoundSettings`
 * - 전투 중 대량 호출 대비: 효과음별 최소 간격(throttle) + 동시 발음 수 상한
 */

export type SfxName =
  | "HIT"
  | "SLASH"
  | "ARROW"
  | "MAGIC"
  | "FIRE"
  | "EXPLOSION"
  | "LIGHTNING"
  | "LASER"
  | "CRUSH"
  | "POISON"
  | "HEAL"
  | "KILL"
  | "CORE"
  | "ROAR"
  | "PLACE"
  | "RECALL"
  | "CLICK"
  | "LEVEL_UP"
  | "UNLOCK"
  | "VICTORY"
  | "DEFEAT"
  | "BATTLE_START"
  | "COMBO";

/** 같은 효과음 재발음 최소 간격 (초) */
const MIN_GAP: Partial<Record<SfxName, number>> = {
  HIT: 0.05,
  SLASH: 0.05,
  ARROW: 0.06,
  MAGIC: 0.07,
  FIRE: 0.09,
  POISON: 0.12,
  HEAL: 0.12,
  KILL: 0.06,
  LASER: 0.12,
  EXPLOSION: 0.08,
  LIGHTNING: 0.1,
  CRUSH: 0.1,
  ROAR: 0.8,
  CORE: 0.15,
};

/** 동시에 울리는 전투 효과음 상한 */
const MAX_VOICES = 14;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = false;
let volume = 0.8;
let voices = 0;
const lastPlayed = new Map<SfxName, number>();
let unlockBound = false;
/** resume 을 시도했는데 살아나지 않은 횟수 — 2번 넘으면 컨텍스트를 새로 만든다 */
let failedWakes = 0;
let wakeCheck: ReturnType<typeof setTimeout> | null = null;
const readyListeners = new Set<() => void>();
const resetListeners = new Set<() => void>();

/** 오디오가 "running" 이 될 때마다 (BGM 재생 재개용) */
export function onAudioReady(cb: () => void): () => void {
  readyListeners.add(cb);
  return () => readyListeners.delete(cb);
}

/** 컨텍스트를 새로 만들었을 때 (BGM 은 이전 컨텍스트의 노드를 버려야 한다) */
export function onAudioReset(cb: () => void): () => void {
  resetListeners.add(cb);
  return () => resetListeners.delete(cb);
}

function ensureContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    ctx = new Ctor();
  } catch {
    return null;
  }
  const created = ctx;
  created.addEventListener("statechange", () => {
    if (created !== ctx) return;
    if (created.state === "running") {
      failedWakes = 0;
      readyListeners.forEach((cb) => cb());
    }
  });
  master = ctx.createGain();
  master.gain.value = muted ? 0 : volume;
  // 가벼운 컴프레서로 다중 발음 시 클리핑 방지
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.knee.value = 10;
  comp.ratio.value = 6;
  comp.attack.value = 0.003;
  comp.release.value = 0.12;
  master.connect(comp);
  comp.connect(ctx.destination);
  // 1초 화이트 노이즈 (폭발·타격·바람 소리 재료)
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noiseBuf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return ctx;
}

/** BGM 등 다른 오디오 모듈과 AudioContext 공유 (첫 입력 전에는 null 일 수 있음) */
export function getAudioContext(): AudioContext | null {
  return ensureContext();
}

/** 지금 컨텍스트를 버리고 새로 만든다 — 사용자 입력 처리 중에만 부른다 */
function recreateContext() {
  const old = ctx;
  ctx = null;
  master = null;
  noiseBuf = null;
  voices = 0;
  lastPlayed.clear();
  failedWakes = 0;
  if (old) void old.close().catch(() => {});
  resetListeners.forEach((cb) => cb());
  ensureContext();
}

/**
 * 오디오 깨우기 — "running" 이 아니면 resume.
 * 사용자 입력(gesture=true) 중에 여러 번 깨워도 안 살아나면 새 컨텍스트를 만든다 (iOS 가 가끔 영영 멈춘 컨텍스트를 남긴다).
 */
function wake(gesture: boolean) {
  if (typeof document !== "undefined" && document.hidden) return;
  let c = ensureContext();
  if (!c || c.state === "running") return;
  if (gesture && (c.state === "closed" || failedWakes >= 2)) {
    recreateContext();
    c = ctx;
    if (!c || c.state === "running") return;
  }
  void c.resume().catch(() => {});
  // iOS 는 interrupted 상태에서 resume 약속이 끝나지 않기도 한다 — 0.5초 뒤에도 안 살아났으면 실패로 센다 (탭 한 번에 1회)
  if (gesture && !wakeCheck) {
    const target = c;
    wakeCheck = setTimeout(() => {
      wakeCheck = null;
      if (target === ctx && target.state !== "running") failedWakes++;
    }, 500);
  }
}

/** 사용자 입력마다 AudioContext 를 깨운다 (앱 시작 시 1회 호출) */
export function initSound() {
  if (unlockBound || typeof window === "undefined") return;
  unlockBound = true;
  const unlock = () => wake(true);
  // 터치에서는 pointerdown 이 "사용자 활성화"로 인정되지 않는 브라우저가 있어 pointerup · touchend · click 도 듣는다
  const opts = { capture: true, passive: true } as const;
  for (const ev of ["pointerdown", "pointerup", "touchend", "click", "keydown"] as const) window.addEventListener(ev, unlock, opts);
  // 탭 숨김 → 일시정지, 돌아오면 재개 (입력 없이 재개가 막히면 다음 터치 때 unlock 이 깨운다)
  document.addEventListener("visibilitychange", () => {
    const c = ctx;
    if (!c) return;
    if (document.hidden) {
      if (c.state === "running") void c.suspend().catch(() => {});
    } else wake(false);
  });
  window.addEventListener("pageshow", () => wake(false));
  window.addEventListener("focus", () => wake(false));
}

/** 설정 모달 음소거 / 효과음 볼륨 연동 */
export function syncSoundSettings(opts: { muted: boolean; sfxVolume: number }) {
  muted = opts.muted;
  volume = Math.min(1, Math.max(0, opts.sfxVolume));
  if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : volume, ctx.currentTime, 0.02);
}

/* ------------------------------------------------------------------ */
/* 합성 프리미티브                                                       */
/* ------------------------------------------------------------------ */

interface ToneOpts {
  type?: OscillatorType;
  freq: number;
  /** 끝 주파수 (지수 램프) */
  to?: number;
  dur: number;
  gain?: number;
  attack?: number;
  delay?: number;
  detune?: number;
}

/** 현재 재생 중인 효과음의 높낮이 배율 (같은 소리가 반복돼도 덜 기계적으로) */
let pitch = 1;

function tone(c: AudioContext, out: AudioNode, o: ToneOpts) {
  const t0 = c.currentTime + (o.delay ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? "sine";
  osc.frequency.setValueAtTime(o.freq * pitch, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to * pitch), t0 + o.dur);
  if (o.detune) osc.detune.value = o.detune;
  const peak = o.gain ?? 0.3;
  const atk = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(g);
  g.connect(out);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.02);
}

interface NoiseOpts {
  dur: number;
  gain?: number;
  filter?: BiquadFilterType;
  freq?: number;
  /** 필터 끝 주파수 */
  to?: number;
  q?: number;
  attack?: number;
  delay?: number;
}

function noise(c: AudioContext, out: AudioNode, o: NoiseOpts) {
  if (!noiseBuf) return;
  const t0 = c.currentTime + (o.delay ?? 0);
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = o.filter ?? "lowpass";
  f.frequency.setValueAtTime((o.freq ?? 1200) * pitch, t0);
  if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.to * pitch), t0 + o.dur);
  f.Q.value = o.q ?? 0.8;
  const g = c.createGain();
  const peak = o.gain ?? 0.3;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + (o.attack ?? 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  src.connect(f);
  f.connect(g);
  g.connect(out);
  src.start(t0, Math.random() * 0.5);
  src.stop(t0 + o.dur + 0.02);
}

/** 음계 (반음 n 개 위) */
const note = (base: number, semis: number) => base * Math.pow(2, semis / 12);

/* ------------------------------------------------------------------ */
/* 효과음 레시피                                                         */
/* ------------------------------------------------------------------ */

type Recipe = (c: AudioContext, out: AudioNode) => number;

/** 반환값 = 대략적인 길이(초) — 동시 발음 수 관리용 */
const RECIPES: Record<SfxName, Recipe> = {
  COMBO: (c, o) => {
    // 짧게 올라가는 반짝 화음 (높이는 playSfx semis 로 콤보 수만큼 올라감)
    tone(c, o, { type: "triangle", freq: note(660, 0), dur: 0.09, gain: 0.12 });
    tone(c, o, { type: "triangle", freq: note(660, 4), dur: 0.09, gain: 0.12, delay: 0.05 });
    tone(c, o, { type: "sine", freq: note(660, 7), dur: 0.22, gain: 0.14, delay: 0.1 });
    tone(c, o, { type: "sine", freq: note(1320, 7), dur: 0.18, gain: 0.04, delay: 0.1 });
    return 0.32;
  },
  HIT: (c, o) => {
    noise(c, o, { dur: 0.07, gain: 0.32, filter: "bandpass", freq: 1800, q: 1.2 });
    tone(c, o, { type: "triangle", freq: 220, to: 90, dur: 0.08, gain: 0.25 });
    return 0.09;
  },
  SLASH: (c, o) => {
    noise(c, o, { dur: 0.11, gain: 0.26, filter: "highpass", freq: 2500, to: 6000, q: 0.7 });
    tone(c, o, { type: "square", freq: 180, to: 110, dur: 0.05, gain: 0.08 });
    return 0.12;
  },
  ARROW: (c, o) => {
    noise(c, o, { dur: 0.14, gain: 0.16, filter: "bandpass", freq: 3200, to: 1400, q: 4 });
    tone(c, o, { type: "triangle", freq: 900, to: 500, dur: 0.06, gain: 0.07 });
    return 0.15;
  },
  MAGIC: (c, o) => {
    tone(c, o, { type: "sine", freq: 660, to: 1320, dur: 0.16, gain: 0.14 });
    tone(c, o, { type: "triangle", freq: 990, to: 1980, dur: 0.12, gain: 0.07, delay: 0.03 });
    return 0.18;
  },
  FIRE: (c, o) => {
    noise(c, o, { dur: 0.3, gain: 0.22, filter: "lowpass", freq: 900, to: 300, attack: 0.03 });
    noise(c, o, { dur: 0.18, gain: 0.08, filter: "bandpass", freq: 2400, q: 2 });
    return 0.3;
  },
  EXPLOSION: (c, o) => {
    noise(c, o, { dur: 0.6, gain: 0.55, filter: "lowpass", freq: 1600, to: 90, q: 0.6 });
    tone(c, o, { type: "sine", freq: 120, to: 32, dur: 0.5, gain: 0.5 });
    tone(c, o, { type: "square", freq: 70, to: 30, dur: 0.18, gain: 0.12 });
    return 0.6;
  },
  LIGHTNING: (c, o) => {
    noise(c, o, { dur: 0.08, gain: 0.5, filter: "highpass", freq: 3000 });
    tone(c, o, { type: "sawtooth", freq: 1800, to: 80, dur: 0.22, gain: 0.18 });
    noise(c, o, { dur: 0.55, gain: 0.35, filter: "lowpass", freq: 700, to: 60, delay: 0.05 });
    return 0.6;
  },
  LASER: (c, o) => {
    tone(c, o, { type: "sawtooth", freq: 1400, to: 300, dur: 0.32, gain: 0.12 });
    tone(c, o, { type: "square", freq: 700, to: 150, dur: 0.3, gain: 0.06, detune: 12 });
    return 0.33;
  },
  CRUSH: (c, o) => {
    noise(c, o, { dur: 0.25, gain: 0.45, filter: "lowpass", freq: 500, to: 80 });
    tone(c, o, { type: "triangle", freq: 90, to: 40, dur: 0.25, gain: 0.45 });
    noise(c, o, { dur: 0.12, gain: 0.18, filter: "bandpass", freq: 1200, q: 1.5, delay: 0.06 });
    return 0.3;
  },
  POISON: (c, o) => {
    for (let i = 0; i < 3; i++) tone(c, o, { type: "sine", freq: 300 + i * 90, to: 520 + i * 120, dur: 0.08, gain: 0.08, delay: i * 0.06 });
    noise(c, o, { dur: 0.3, gain: 0.07, filter: "bandpass", freq: 600, q: 3 });
    return 0.3;
  },
  HEAL: (c, o) => {
    tone(c, o, { type: "sine", freq: note(880, 0), dur: 0.18, gain: 0.08 });
    tone(c, o, { type: "sine", freq: note(880, 7), dur: 0.2, gain: 0.07, delay: 0.06 });
    return 0.26;
  },
  KILL: (c, o) => {
    tone(c, o, { type: "triangle", freq: 420, to: 140, dur: 0.14, gain: 0.14 });
    noise(c, o, { dur: 0.1, gain: 0.12, filter: "bandpass", freq: 900, q: 1 });
    return 0.15;
  },
  CORE: (c, o) => {
    tone(c, o, { type: "sawtooth", freq: 160, to: 70, dur: 0.35, gain: 0.25 });
    tone(c, o, { type: "square", freq: 155, to: 68, dur: 0.35, gain: 0.1, detune: 20 });
    return 0.36;
  },
  ROAR: (c, o) => {
    tone(c, o, { type: "sawtooth", freq: 110, to: 70, dur: 0.5, gain: 0.18, attack: 0.05 });
    tone(c, o, { type: "sawtooth", freq: 113, to: 66, dur: 0.5, gain: 0.12, attack: 0.05, detune: 30 });
    noise(c, o, { dur: 0.5, gain: 0.14, filter: "bandpass", freq: 400, q: 2, attack: 0.05 });
    return 0.5;
  },
  PLACE: (c, o) => {
    tone(c, o, { type: "triangle", freq: 300, to: 180, dur: 0.09, gain: 0.25 });
    noise(c, o, { dur: 0.05, gain: 0.12, filter: "lowpass", freq: 900 });
    return 0.1;
  },
  RECALL: (c, o) => {
    tone(c, o, { type: "sine", freq: 520, to: 260, dur: 0.12, gain: 0.14 });
    return 0.12;
  },
  CLICK: (c, o) => {
    tone(c, o, { type: "square", freq: 900, dur: 0.03, gain: 0.05 });
    return 0.04;
  },
  BATTLE_START: (c, o) => {
    tone(c, o, { type: "sawtooth", freq: note(220, 0), dur: 0.16, gain: 0.12 });
    tone(c, o, { type: "sawtooth", freq: note(220, 5), dur: 0.16, gain: 0.12, delay: 0.12 });
    tone(c, o, { type: "sawtooth", freq: note(220, 12), dur: 0.36, gain: 0.14, delay: 0.24 });
    noise(c, o, { dur: 0.4, gain: 0.12, filter: "lowpass", freq: 300, delay: 0.24 });
    return 0.6;
  },
  LEVEL_UP: (c, o) => {
    const base = 523.25;
    [0, 4, 7, 12].forEach((s, i) => tone(c, o, { type: "triangle", freq: note(base, s), dur: 0.16, gain: 0.16, delay: i * 0.07 }));
    tone(c, o, { type: "sine", freq: note(base, 24), dur: 0.35, gain: 0.08, delay: 0.28 });
    return 0.65;
  },
  UNLOCK: (c, o) => {
    const base = 659.25;
    [0, 7, 12, 16, 19].forEach((s, i) => tone(c, o, { type: "sine", freq: note(base, s), dur: 0.5, gain: 0.1, delay: i * 0.06 }));
    [0, 7, 12].forEach((s, i) => tone(c, o, { type: "triangle", freq: note(base, s + 12), dur: 0.6, gain: 0.05, delay: 0.3 + i * 0.05 }));
    noise(c, o, { dur: 0.8, gain: 0.04, filter: "highpass", freq: 6000, delay: 0.25 });
    return 1.1;
  },
  VICTORY: (c, o) => {
    const base = 392;
    const seq: [number, number, number][] = [
      [0, 0, 0.14],
      [4, 0.13, 0.14],
      [7, 0.26, 0.14],
      [12, 0.39, 0.5],
    ];
    for (const [s, d, len] of seq) {
      tone(c, o, { type: "square", freq: note(base, s), dur: len, gain: 0.1, delay: d });
      tone(c, o, { type: "triangle", freq: note(base, s - 12), dur: len, gain: 0.14, delay: d });
    }
    [4, 7, 12].forEach((s) => tone(c, o, { type: "sine", freq: note(base, s + 12), dur: 0.7, gain: 0.05, delay: 0.39 }));
    return 1.1;
  },
  DEFEAT: (c, o) => {
    const base = 330;
    [0, -1, -3, -7].forEach((s, i) => tone(c, o, { type: "triangle", freq: note(base, s), dur: i === 3 ? 0.8 : 0.26, gain: 0.16, delay: i * 0.24 }));
    tone(c, o, { type: "sawtooth", freq: note(base, -19), to: note(base, -24), dur: 1.2, gain: 0.06, delay: 0.72 });
    return 1.9;
  },
};

/** 전투 외 UI 효과음은 동시 발음 제한을 받지 않는다 */
const UI_SFX = new Set<SfxName>(["LEVEL_UP", "UNLOCK", "VICTORY", "DEFEAT", "BATTLE_START", "CLICK", "PLACE", "RECALL"]);

/** 상황을 알려 주는 중요한 소리 — 타격음이 많아도 빠지지 않는다 */
const PRIORITY_SFX = new Set<SfxName>(["CORE", "ROAR", "EXPLOSION", "LIGHTNING", "MAGIC", "COMBO"]);

/** 높낮이 흔들림 폭 (반음 단위) — 타격 · 처치음만 */
const PITCH_JITTER: Partial<Record<SfxName, number>> = { HIT: 2, SLASH: 2, ARROW: 1.5, KILL: 2.5, CRUSH: 1.5, MAGIC: 1 };

/** semis: 반음 단위 높이 (연속 처치 콤보 등) */
export function playSfx(name: SfxName, semis = 0) {
  if (muted || volume <= 0) return;
  const c = ensureContext();
  if (!c || !master || c.state !== "running") return;
  const now = c.currentTime;
  const gap = MIN_GAP[name] ?? 0;
  const last = lastPlayed.get(name) ?? -1;
  if (now - last < gap) return;
  if (!UI_SFX.has(name) && !PRIORITY_SFX.has(name) && voices >= MAX_VOICES) return;
  lastPlayed.set(name, now);
  try {
    const j = PITCH_JITTER[name] ?? 0;
    pitch = Math.pow(2, (semis + (j ? (Math.random() * 2 - 1) * j : 0)) / 12);
    const len = RECIPES[name](c, master);
    pitch = 1;
    voices++;
    setTimeout(() => {
      voices = Math.max(0, voices - 1);
    }, len * 1000);
  } catch {
    /* 오디오 노드 생성 실패는 무시 (게임 진행에 영향 없음) */
  }
}
