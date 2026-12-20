import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Play, Sparkles, Volume2, X } from 'lucide-react';
import { CARTOON_TONE_PRESETS } from '../../config/companionConfig';
import {
  conversationService,
  type BackendHealthStatus,
} from '../../services/conversationService';
import { textToSpeechService } from '../../services/textToSpeechService';
import type {
  BackdropTheme,
  CartoonTonePreset,
  CompanionSettings,
  RenderMode,
} from '../../types/companion';

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
  settings: CompanionSettings;
  onUpdateSettings: (patch: Partial<CompanionSettings>) => void;
  onSelectTone: (tone: CartoonTonePreset) => void;
  onTestVoice: () => void;
}

const TONE_ORDER: CartoonTonePreset[] = [
  'crazy-men',
  'cool-men',
  'hyper-men',
  'robot-men',
  'chipmunk',
  'cute',
];

function speedLabel(rate: number): string {
  if (rate < 0.92) return 'Slow';
  if (rate > 1.15) return 'Fast';
  return 'Normal';
}

function pitchLabel(pitch: number): string {
  if (pitch < 0.92) return 'Deep Male';
  if (pitch > 1.12) return 'Light / High';
  return 'Balanced';
}

export function SettingsDialog({
  open,
  onClose,
  settings,
  onUpdateSettings,
  onSelectTone,
  onTestVoice,
}: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() =>
    textToSpeechService.getAvailableVoices(),
  );
  const [backendStatus, setBackendStatus] = useState<BackendHealthStatus | null>(null);

  useEffect(() => {
    return textToSpeechService.subscribeVoices((list) => setVoices(list));
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void conversationService.checkHealth().then((status) => {
      if (active) setBackendStatus(status);
    });
    return () => {
      active = false;
    };
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };

    const needsFallback =
      typeof HTMLDialogElement !== 'undefined' &&
      !('closedBy' in HTMLDialogElement.prototype);
    if (needsFallback) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (needsFallback) {
        dialog.removeEventListener('pointerdown', handlePointerDown);
        dialog.removeEventListener('pointerup', handlePointerUp);
      }
    };
  }, [onClose]);

  const closedByProps = { closedby: 'any' } as Record<string, string>;

  return (
    <dialog
      ref={dialogRef}
      {...closedByProps}
      aria-labelledby="thiyagis-settings-title"
    >
      <div className="flex max-h-[min(88dvh,780px)] flex-col overflow-hidden">
        {/* Clean Header */}
        <div className="flex items-center justify-between border-b border-pink-200/15 px-5 py-4">
          <div>
            <h1
              id="thiyagis-settings-title"
              className="font-display text-xl font-bold text-white"
            >
              Settings
            </h1>
            <p className="text-xs font-semibold text-pink-200/80">
              Pick a voice style, scene look, and microphone behavior
            </p>
          </div>
          <form method="dialog">
            <button
              type="submit"
              aria-label="Close settings"
              autoFocus
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white hover:bg-pink-500/35"
            >
              <X className="h-4 w-4" />
            </button>
          </form>
        </div>

        {/* Simple, crystal-clear scrollable controls */}
        <div className="space-y-5 overflow-y-auto px-5 py-4 text-sm">
          {/* SECTION 1: Voice Style */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-white">
                <Volume2 className="h-4 w-4 text-pink-300" />
                Voice Style (Repeat Mode)
              </h2>
              <button
                type="button"
                onClick={onTestVoice}
                className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-400 to-purple-500 px-3.5 py-1.5 text-xs font-extrabold text-white shadow-sm hover:brightness-110"
              >
                <Play className="h-3 w-3 fill-current" />
                Test Voice
              </button>
            </div>

            <p className="text-xs text-pink-100/75">
              Speak in <strong>Tamil, English, or Tanglish</strong> — Thiyagis records your real voice and changes it into the style you pick below:
            </p>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TONE_ORDER.map((key) => {
                const preset = CARTOON_TONE_PRESETS[key];
                const active = settings.voiceTone === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectTone(key)}
                    className={`rounded-2xl p-3 text-left ring-1 transition ${
                      active
                        ? 'bg-gradient-to-br from-pink-500/35 to-purple-500/35 text-white ring-pink-300 shadow-[0_0_16px_rgba(244,114,182,0.28)]'
                        : 'bg-white/5 text-pink-100/85 ring-white/10 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-sm font-extrabold">
                      <span aria-hidden="true">{preset.emoji}</span>
                      <span>{preset.label}</span>
                    </div>
                    <div className="mt-1 text-[11px] leading-snug text-pink-100/70">
                      {preset.desc}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Sound toggles */}
            <div className="space-y-2">
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                <div>
                  <div className="font-bold text-white">Sound On</div>
                  <div className="text-xs text-pink-100/70">
                    Let Thiyagis talk out loud
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.voiceEnabled}
                  onChange={(e) => onUpdateSettings({ voiceEnabled: e.target.checked })}
                  className="h-5 w-5 accent-pink-400"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                <div>
                  <div className="font-bold text-white">Keep Listening Automatically</div>
                  <div className="text-xs text-pink-100/70">
                    Turn the mic back on right after he finishes speaking
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoRestartMic}
                  onChange={(e) => onUpdateSettings({ autoRestartMic: e.target.checked })}
                  className="h-5 w-5 accent-pink-400"
                />
              </label>
            </div>

            {/* Clear Volume + Speaker Voice sliders */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <label className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                <div className="mb-1 flex justify-between text-xs font-bold">
                  <span>Volume</span>
                  <span className="text-pink-200">{Math.round(settings.speechVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={settings.speechVolume}
                  onChange={(e) => onUpdateSettings({ speechVolume: Number(e.target.value) })}
                  className="theme-slider w-full"
                />
              </label>

              <label className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                <div className="mb-1 flex justify-between text-xs font-bold">
                  <span>Speed</span>
                  <span className="text-pink-200">{speedLabel(settings.speechRate)}</span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.4}
                  step={0.05}
                  value={settings.speechRate}
                  onChange={(e) => onUpdateSettings({ speechRate: Number(e.target.value) })}
                  className="theme-slider w-full"
                />
              </label>

              <label className="rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                <div className="mb-1 flex justify-between text-xs font-bold">
                  <span>Tone</span>
                  <span className="text-pink-200">{pitchLabel(settings.speechPitch)}</span>
                </div>
                <input
                  type="range"
                  min={0.7}
                  max={1.4}
                  step={0.05}
                  value={settings.speechPitch}
                  onChange={(e) => onUpdateSettings({ speechPitch: Number(e.target.value) })}
                  className="theme-slider w-full"
                />
              </label>
            </div>

            <label className="block rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold">
                <span className="text-white">Text-Reading Voice (for greetings & taps)</span>
                <span className="text-pink-200/70">Auto picks male</span>
              </div>
              <select
                value={settings.preferredVoiceUri}
                onChange={(e) => onUpdateSettings({ preferredVoiceUri: e.target.value })}
                className="w-full rounded-xl bg-[#1d0b2d] px-3 py-2 text-xs font-semibold text-white ring-1 ring-pink-200/25"
              >
                <option value="">Auto (Best Male Voice)</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>
          </section>

          {/* SECTION 2: Look & Background */}
          <section className="space-y-3 border-t border-white/10 pt-4">
            <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-white">
              <Sparkles className="h-4 w-4 text-pink-300" />
              Background & Effects
            </h2>

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
              <div>
                <div className="font-bold text-white">Background Scene</div>
                <div className="text-xs text-pink-100/70">Choose your favorite backdrop</div>
              </div>
              <div className="flex rounded-xl bg-black/40 p-1">
                {(
                  [
                    { id: 'romantic', label: 'Blossom' },
                    { id: 'forest', label: 'Forest' },
                  ] as { id: BackdropTheme; label: string }[]
                ).map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => onUpdateSettings({ backdrop: bg.id })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                      settings.backdrop === bg.id
                        ? 'bg-pink-400 text-[#21072c]'
                        : 'text-pink-100/75 hover:text-white'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex cursor-pointer items-center justify-between rounded-xl bg-white/5 p-3 text-xs font-bold ring-1 ring-white/10">
                <span>Glowing Hearts</span>
                <input
                  type="checkbox"
                  checked={settings.showHearts}
                  onChange={(e) => onUpdateSettings({ showHearts: e.target.checked })}
                  className="h-4 w-4 accent-pink-400"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-xl bg-white/5 p-3 text-xs font-bold ring-1 ring-white/10">
                <span>Falling Petals</span>
                <input
                  type="checkbox"
                  checked={settings.showPetals}
                  onChange={(e) => onUpdateSettings({ showPetals: e.target.checked })}
                  className="h-4 w-4 accent-pink-400"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
              <div>
                <div className="font-bold text-white">Head Look-At</div>
                <div className="text-xs text-pink-100/70">Gentle tilt when moving your cursor</div>
              </div>
              <div className="flex rounded-xl bg-black/40 p-1">
                {[
                  { label: 'Off', value: 0 },
                  { label: 'Subtle', value: 0.3 },
                  { label: 'More', value: 0.75 },
                ].map((opt) => {
                  const active = Math.abs(settings.parallaxStrength - opt.value) < 0.16;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => onUpdateSettings({ parallaxStrength: opt.value })}
                      className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${
                        active
                          ? 'bg-pink-400 text-[#21072c]'
                          : 'text-pink-100/75 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* SECTION 3: Collapsible Advanced / AI Setup (kept clean so main settings stay simple!) */}
          <details className="group rounded-2xl bg-black/25 ring-1 ring-pink-200/15">
            <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-xs font-extrabold text-pink-200">
              <span>Advanced &amp; Smart AI Chat Setup</span>
              <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
            </summary>
            <div className="space-y-3 border-t border-white/10 px-4 py-3 text-xs text-pink-100/80">
              <div className="flex items-center justify-between">
                <span>Repeat Mode Method</span>
                <div className="flex rounded-lg bg-black/40 p-0.5">
                  {(
                    [
                      { id: 'audio-pitch', label: 'Real Voice' },
                      { id: 'tts', label: 'Read Text' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateSettings({ repeatAudioMode: item.id })}
                      className={`rounded px-2 py-1 text-[11px] font-bold ${
                        settings.repeatAudioMode === item.id
                          ? 'bg-pink-400 text-[#21072c]'
                          : 'text-pink-100/70'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span>Character Style</span>
                <div className="flex rounded-lg bg-black/40 p-0.5">
                  {(
                    [
                      { id: 'animated', label: 'Animated HD' },
                      { id: 'reference', label: 'Photo' },
                    ] as { id: RenderMode; label: string }[]
                  ).map((rm) => (
                    <button
                      key={rm.id}
                      type="button"
                      onClick={() => onUpdateSettings({ renderMode: rm.id })}
                      className={`rounded px-2 py-1 text-[11px] font-bold ${
                        settings.renderMode === rm.id
                          ? 'bg-pink-400 text-[#21072c]'
                          : 'text-pink-100/70'
                      }`}
                    >
                      {rm.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-white/5 p-3 space-y-1">
                <div className="font-bold text-white">AI Chat Backend Status</div>
                <div>
                  Server:{' '}
                  <strong className={backendStatus?.online ? 'text-emerald-300' : 'text-amber-300'}>
                    {backendStatus === null
                      ? 'Checking…'
                      : backendStatus.online
                        ? 'Connected'
                        : 'Offline (start with npm run server)'}
                  </strong>
                </div>
                {backendStatus?.online && (
                  <div>
                    AI Key:{' '}
                    <strong className={backendStatus.llmConfigured ? 'text-emerald-300' : 'text-amber-300'}>
                      {backendStatus.llmConfigured
                        ? `Ready (${backendStatus.llmProvider})`
                        : 'Add GEMINI_API_KEY or OPENAI_API_KEY in .env'}
                    </strong>
                  </div>
                )}
              </div>
            </div>
          </details>
        </div>
      </div>
    </dialog>
  );
}
