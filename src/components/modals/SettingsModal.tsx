"use client";

import { AudioLines, AudioWaveform, BookOpen, Download, Gamepad2, Share2, Trash2, Vibrate, Volume2, Zap, VolumeX } from "lucide-react";
import { useState, useSyncExternalStore, type ReactNode } from "react";

import { playSfx, syncSoundSettings } from "@/engine/sound";
import { BGM_CREDITS } from "@/engine/bgm";
import { canPromptInstall, isIos, isStandalone, promptInstall, shareGame, subscribeInstall } from "@/engine/pwa";
import { useGameStore } from "@/store/useGameStore";
import { BASE_PATH } from "@/lib/basePath";

import { GameButton, cx } from "../ui/GameUI";
import { GameIcon } from "../ui/GameIcons";
import { ModalFrame } from "./ModalFrame";

function Row({ icon, label, children, dim }: { icon: ReactNode; label: string; children: ReactNode; dim?: boolean }) {
  return (
    <div className={cx("flex items-center gap-3 rounded-lg bg-black/35 px-3 py-2.5", dim && "opacity-40")}>
      <span className="text-amber-300/90">{icon}</span>
      <span className="flex-1 text-[13px] font-bold text-bone">{label}</span>
      {children}
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cx(
        "relative h-6 w-11 rounded-full border transition-colors",
        on ? "border-amber-400/70 bg-amber-700" : "border-stone-600 bg-stone-900",
      )}
    >
      <span
        className={cx(
          "absolute top-0.5 size-[18px] rounded-full bg-gradient-to-b from-stone-100 to-stone-400 shadow transition-[left]",
          on ? "left-[22px]" : "left-0.5",
        )}
      />
    </button>
  );
}

function Slider({ value, onChange, disabled, label }: { value: number; onChange: (v: number) => void; disabled?: boolean; label: string }) {
  return (
    <input
      type="range"
      aria-label={label}
      min={0}
      max={100}
      step={5}
      value={Math.round(value * 100)}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value) / 100)}
      className="w-28 accent-amber-500"
    />
  );
}

function AppRow() {
  const canInstall = useSyncExternalStore(subscribeInstall, canPromptInstall, () => false);
  const standalone = useSyncExternalStore(() => () => {}, isStandalone, () => true);
  const ios = useSyncExternalStore(() => () => {}, isIos, () => false);
  const [note, setNote] = useState<string | null>(null);
  return (
    <div className="rounded-lg border border-stone-800 bg-black/30 p-2.5">
      <div className="flex gap-2">
        {!standalone && canInstall && (
          <GameButton variant="primary" className="h-9 flex-1 text-xs" onClick={() => void promptInstall()}>
            <Download className="size-3.5" /> 앱 설치
          </GameButton>
        )}
        <GameButton className="h-9 flex-1 text-xs" onClick={async () => setNote(await shareGame())}>
          <Share2 className="size-3.5" /> 게임 공유
        </GameButton>
      </div>
      {!standalone && !canInstall && (
        <p className="mt-1.5 text-[12px] leading-snug text-stone-400">
          {ios ? "Safari 공유 버튼 → '홈 화면에 추가' 후 홈 화면 아이콘으로 실행하면 주소창 없이 전체 화면으로 즐길 수 있어요." : "브라우저 메뉴의 '앱 설치' 또는 '홈 화면에 추가'로 설치하면 주소창 없이 전체 화면으로 실행돼요."}
        </p>
      )}
      {note && <p className="mt-1.5 break-all text-[12px] text-amber-200/80">{note}</p>}
    </div>
  );
}

/** 튜토리얼 가이드 카드 다시 보기 (SPEC §2.4) */
function GuidesRow() {
  const seen = useGameStore((s) => s.seenGuides.length);
  const resetGuides = useGameStore((s) => s.resetGuides);
  return (
    <Row icon={<BookOpen className="size-4" />} label="튜토리얼">
      {seen > 0 ? (
        <GameButton className="h-8 px-2.5 text-[12px]" onClick={resetGuides}>
          다시 보기
        </GameButton>
      ) : (
        <span className="text-[12px] font-bold text-stone-400">처음 마주칠 때 표시</span>
      )}
    </Row>
  );
}

export function SettingsModal() {
  const settings = useGameStore((s) => s.settings);
  const updateSettings = useGameStore((s) => s.updateSettings);
  const closeOverlay = useGameStore((s) => s.closeOverlay);
  const resetSave = useGameStore((s) => s.resetSave);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <ModalFrame title="설정" icon={<GameIcon name="gear" size={24} />} onClose={closeOverlay}>
      <div className="game-scroll flex min-h-0 flex-1 flex-col gap-2 p-3">
        <Row icon={settings.muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />} label="음소거">
          <Toggle
            label="음소거"
            on={settings.muted}
            onChange={(muted) => {
              updateSettings({ muted });
              // 해제 즉시 확인음 (스토어 → 사운드 동기화보다 먼저 반영)
              syncSoundSettings({ muted, sfxVolume: settings.sfxVolume });
              if (!muted) playSfx("CLICK");
            }}
          />
        </Row>
        <Row icon={<AudioLines className="size-4" />} label="배경음" dim={settings.muted}>
          <Slider label="배경음" value={settings.bgmVolume} disabled={settings.muted} onChange={(bgmVolume) => updateSettings({ bgmVolume })} />
        </Row>
        <Row icon={<AudioWaveform className="size-4" />} label="효과음" dim={settings.muted}>
          <Slider label="효과음" value={settings.sfxVolume} disabled={settings.muted} onChange={(sfxVolume) => {
              updateSettings({ sfxVolume });
              syncSoundSettings({ muted: settings.muted, sfxVolume });
              playSfx("HIT");
            }} />
        </Row>
        <Row icon={<Vibrate className="size-4" />} label="진동">
          <Toggle label="진동" on={settings.vibration} onChange={(vibration) => updateSettings({ vibration })} />
        </Row>
        <Row icon={<Zap className="size-4" />} label="화면 흔들림 · 번쩍임">
          <Toggle label="화면 흔들림 · 번쩍임" on={settings.screenFx} onChange={(screenFx) => updateSettings({ screenFx })} />
          <Toggle label="전투 딜 미터" on={settings.damageMeter} onChange={(damageMeter) => updateSettings({ damageMeter })} />
        </Row>

        <GuidesRow />

        <AppRow />

        {/* 게임 천국(/dmk/)에 들어 있을 때만: 사이트 게임 목록(이 앱 밖의 /)으로. 진행은 자동 저장이라 그대로 남는다 */}
        {BASE_PATH ? (
          <GameButton className="h-10 w-full text-[13px]" onClick={() => window.location.assign(new URL("/", window.location.href).href)}>
            <Gamepad2 className="size-4" /> 다른 게임 하러 가기
          </GameButton>
        ) : null}

        <div className="rounded-lg border border-red-900/60 bg-red-950/30 p-3">
          <p className="text-[12px] font-bold text-red-200">세이브 초기화</p>
          <p className="mt-0.5 text-[12px] leading-snug text-red-200/60">
            모든 진행(스테이지, 골드, 해금, 특성)이 삭제되고 타이틀로 돌아갑니다.
          </p>
          {confirmReset ? (
            <div className="mt-2.5 flex gap-2">
              <GameButton className="h-9 flex-1 text-xs" onClick={() => setConfirmReset(false)}>
                취소
              </GameButton>
              <GameButton variant="danger" className="h-9 flex-1 text-xs" onClick={resetSave}>
                <Trash2 className="size-3.5" /> 정말 초기화
              </GameButton>
            </div>
          ) : (
            <GameButton variant="danger" className="mt-2.5 h-9 w-full text-xs" onClick={() => setConfirmReset(true)}>
              <Trash2 className="size-3.5" /> 세이브 초기화
            </GameButton>
          )}
        </div>
        <div className="rounded-lg border border-stone-800 bg-black/30 px-2.5 py-1.5">
          <p className="text-[11.5px] font-bold text-ash">배경음 (CC0 · OpenGameArt.org)</p>
          <ul className="mt-0.5 space-y-px text-[11.5px] leading-snug text-stone-400">
            {BGM_CREDITS.map((c) => (
              <li key={c.track}>
                <span className="text-stone-300">{c.track}</span> — {c.title} / {c.author}
              </li>
            ))}
          </ul>
        </div>
        <p className="pt-1 text-center font-mono text-[11.5px] text-ash/60">모험가 출입금지 · 자동 저장</p>
      </div>
    </ModalFrame>
  );
}
