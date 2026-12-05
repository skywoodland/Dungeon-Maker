/**
 * 배경음(BGM) — 씬별 4곡을 Web Audio 버퍼로 반복 재생하고, 곡 전환 시 크로스페이드한다.
 *
 * - LOBBY: 타이틀 / 스테이지 선택 · BATTLE: 배치 / 전투 · RESULT: 전투 종료 화면 · BARRACKS: 병영(강화)
 * - HTMLAudioElement 대신 Web Audio 를 쓰는 이유: iOS Safari 는 audio.volume 을 무시해 볼륨 슬라이더가 동작하지 않는다.
 * - 첫 사용자 입력 전에는 AudioContext 가 잠겨 있으므로, 잠금이 풀리면 마지막으로 요청한 곡을 재생한다.
 * - 탭이 숨겨지면 컨텍스트 전체를 일시정지한다.
 * - 음원: OpenGameArt.org CC0 (출처는 설정 모달 하단 BGM_CREDITS)
 */

import { getAudioContext, onAudioReady, onAudioReset } from "./sound";
import { asset } from "@/lib/basePath";

export type BgmTrack = "LOBBY" | "BATTLE" | "RESULT" | "BARRACKS";

const SRC: Record<BgmTrack, string> = {
  LOBBY: asset("/audio/bgm-lobby.mp3"),
  BATTLE: asset("/audio/bgm-battle.mp3"),
  RESULT: asset("/audio/bgm-result.mp3"),
  BARRACKS: asset("/audio/bgm-barracks.mp3"),
};

/** CC0 — 표기 의무는 없지만 감사의 의미로 남긴다 */
export const BGM_CREDITS: { track: string; title: string; author: string }[] = [
  { track: "로비", title: "Dungeon theme", author: "Katana" },
  { track: "전투", title: "8-bit - Perilous Dungeon", author: "HydroGene" },
  { track: "전투 종료", title: "The Time is Upon Us", author: "The Oracle" },
  { track: "강화", title: "Cave Music", author: "hornpipe2" },
];

/** 곡 전환 페이드 시간 (초) */
const FADE_SEC = 0.8;
/** 효과음 대비 BGM 기본 배율 */
const BGM_HEADROOM = 0.55;

let bus: GainNode | null = null;
let volume = 0.7;
let muted = false;
let desired: BgmTrack | null = null;
let playing: { track: BgmTrack; src: AudioBufferSourceNode; gain: GainNode } | null = null;
const buffers = new Map<BgmTrack, Promise<AudioBuffer | null>>();
let bound = false;

function busOf(c: AudioContext): GainNode {
  if (!bus) {
    bus = c.createGain();
    bus.gain.value = muted ? 0 : volume * BGM_HEADROOM;
    bus.connect(c.destination);
  }
  return bus;
}

function load(c: AudioContext, track: BgmTrack): Promise<AudioBuffer | null> {
  let p = buffers.get(track);
  if (!p) {
    p = fetch(SRC[track])
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => c.decodeAudioData(data))
      .catch(() => {
        buffers.delete(track);
        return null;
      });
    buffers.set(track, p);
  }
  return p;
}

async function apply() {
  const c = getAudioContext();
  if (!c || c.state !== "running") return;
  const want = desired;
  if (playing?.track === want) return;

  // 이전 곡 페이드 아웃
  if (playing) {
    const old = playing;
    playing = null;
    old.gain.gain.cancelScheduledValues(c.currentTime);
    old.gain.gain.setValueAtTime(old.gain.gain.value, c.currentTime);
    old.gain.gain.linearRampToValueAtTime(0, c.currentTime + FADE_SEC);
    old.src.stop(c.currentTime + FADE_SEC + 0.05);
  }
  if (!want) return;

  const buf = await load(c, want);
  // 로딩 중 다른 곡이 요청됐거나 이미 재생 중이면 중단
  if (!buf || desired !== want || playing) return;
  const src = c.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const gain = c.createGain();
  gain.gain.setValueAtTime(0, c.currentTime);
  gain.gain.linearRampToValueAtTime(1, c.currentTime + FADE_SEC);
  src.connect(gain);
  gain.connect(busOf(c));
  src.start();
  playing = { track: want, src, gain };
}

/**
 * 앱 시작 시 1회 — 오디오 컨텍스트가 살아날 때마다 원하는 곡을 재생한다.
 * 깨우기 · 탭 숨김 일시정지는 sound.ts 가 맡는다 (같은 컨텍스트 공유).
 */
export function initBgm() {
  if (bound || typeof window === "undefined") return;
  bound = true;
  onAudioReady(() => void apply());
  // 컨텍스트를 새로 만들면 이전 노드 · 디코딩한 버퍼는 못 쓴다
  onAudioReset(() => {
    try {
      playing?.src.stop();
    } catch {
      /* 이미 멈춤 */
    }
    playing = null;
    bus = null;
    buffers.clear();
  });
  const kick = () => void apply();
  window.addEventListener("pointerup", kick, { passive: true });
  window.addEventListener("keydown", kick);
}

/** 현재 씬에 맞는 곡 요청 (null = 정지) */
export function setBgm(track: BgmTrack | null) {
  desired = track;
  void apply();
}

export function syncBgmSettings(opts: { muted: boolean; bgmVolume: number }) {
  muted = opts.muted;
  volume = Math.min(1, Math.max(0, opts.bgmVolume));
  const c = getAudioContext();
  if (c && bus) bus.gain.setTargetAtTime(muted ? 0 : volume * BGM_HEADROOM, c.currentTime, 0.05);
}
