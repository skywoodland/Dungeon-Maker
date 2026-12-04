"use client";

import { AudioLines, AudioWaveform, BookOpen, Download, Lightbulb, Settings, Share2, Trash2, Vibrate, Volume2, Zap, VolumeX } from "lucide-react";
import { useState, useSyncExternalStore, type ReactNode } from "react";

import { playSfx, syncSoundSettings } from "@/engine/sound";
import { BGM_CREDITS } from "@/engine/bgm";
import { canPromptInstall, isIos, isStandalone, promptInstall, shareGame, subscribeInstall } from "@/engine/pwa";
import { hasTipsOff, resetTips } from "@/data/placementTips";
import { useGameStore } from "@/store/useGameStore";

import { GameButton, cx } from "../ui/GameUI";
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
        <p className="mt-1.5 text-[10.5px] leading-snug text-stone-400">
          {ios ? "Safari 공유 버튼 → '홈 화면에 추가' 후 홈 화면 아이콘으로 실행하면 주소창 없이 전체 화면으로 즐길 수 있어요." : "브라우저 메뉴의 '앱 설치' 또는 '홈 화면에 추가'로 설치하면 주소창 없이 전체 화면으로 실행돼요."}
        </p>
      )}
      {note && <p className="mt-1.5 break-all text-[10.5px] text-amber-200/80">{note}</p>}
    </div>
  );
}

/** 배치 도움말 — 한 번 본 카드도 다시 처음 잡을 때 자동 표시되도록 되돌린다 */
function TipsRow() {
  const [off, setOff] = useState(() => hasTipsOff());
  return (
    <Row icon={<Lightbulb className="size-4" />} label="배치 도움말">
      {off ? (
        <GameButton
          className="h-8 px-2.5 text-[11px]"
          onClick={() => {
            resetTips();
            setOff(false);
          }}
        >
          다시 보기
        </GameButton>
      ) : (
        <span className="text-[11px] font-bold text-stone-400">처음 잡을 때 표시</span>
      )}
    </Row>
  );
}

/** 튜토리얼 가이드 카드 다시 보기 (SPEC §2.4) */
function GuidesRow() {
  const seen = useGameStore((s) => s.seenGuides.length);
  const resetGuides = useGameStore((s) => s.resetGuides);
  return (
    <Row icon={<BookOpen className="size-4" />} label="튜토리얼">
      {seen > 0 ? (
        <GameButton className="h-8 px-2.5 text-[11px]" onClick={resetGuides}>
          다시 보기
        </GameButton>
      ) : (
        <span className="text-[11px] font-bold text-stone-400">처음 마주칠 때 표시</span>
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
    <ModalFrame title="설정" icon={<Settings className="size-4" />} onClose={closeOverlay}>
      <div className="flex flex-col gap-2 p-3">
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
        </Row>

        <TipsRow />

        <GuidesRow />

        <AppRow />

        <div className="rounded-lg border border-red-900/60 bg-red-950/30 p-3">
          <p className="text-[12px] font-bold text-red-200">세이브 초기화</p>
          <p className="mt-0.5 text-[11px] leading-snug text-red-200/60">
            모든 진행(스테이지, 재화, 유닛·함정 레벨)이 삭제되고 타이틀로 돌아갑니다.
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
          <p className="text-[10px] font-bold text-ash">배경음 (CC0 · OpenGameArt.org)</p>
          <ul className="mt-0.5 space-y-px text-[10px] leading-snug text-stone-400">
            {BGM_CREDITS.map((c) => (
              <li key={c.track}>
                <span className="text-stone-300">{c.track}</span> — {c.title} / {c.author}
              </li>
            ))}
          </ul>
        </div>
        <p className="pt-1 text-center font-mono text-[10px] text-ash/60">Dungeon Maker v2 · 자동 저장</p>
      </div>
    </ModalFrame>
  );
}
