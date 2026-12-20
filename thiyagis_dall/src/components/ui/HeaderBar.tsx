import { useEffect, useId, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Globe,
  Heart,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { APP_BRAND, SUPPORTED_LANGUAGES } from '../../config/companionConfig';
import type { LanguageOption, SupportedLanguageCode } from '../../types/companion';

interface HeaderBarProps {
  selectedLanguage: LanguageOption;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  onSelectLanguage: (code: SupportedLanguageCode) => void;
  onOpenSettings: () => void;
}

export function HeaderBar({
  selectedLanguage,
  voiceEnabled,
  onToggleVoice,
  onSelectLanguage,
  onOpenSettings,
}: HeaderBarProps) {
  const popoverId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const popover = popoverRef.current;
    const trigger = triggerRef.current;
    if (!popover || !trigger) return;

    const handleBeforeToggle = () => {
      if (typeof CSS !== 'undefined' && CSS.supports('position-area: bottom')) {
        return;
      }
      const rect = trigger.getBoundingClientRect();
      popover.style.top = `${Math.round(rect.bottom + 8)}px`;
      popover.style.left = `${Math.max(12, Math.round(rect.right - 270))}px`;
    };

    popover.addEventListener('beforetoggle', handleBeforeToggle);
    return () => popover.removeEventListener('beforetoggle', handleBeforeToggle);
  }, []);

  const handleLanguagePick = (code: SupportedLanguageCode) => {
    onSelectLanguage(code);
    const popover = popoverRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
    popover?.hidePopover?.();
  };

  const triggerPopoverProps = { popovertarget: popoverId } as Record<string, string>;
  const popoverElementProps = { popover: 'auto' } as Record<string, string>;

  return (
    <motion.header
      initial={{ opacity: 0, y: -14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="relative z-20 flex h-14 w-full items-center justify-between px-3 pt-2 sm:h-16 sm:px-6"
    >
      {/* Brand Pill */}
      <div className="glass-panel flex items-center gap-2.5 rounded-full py-1.5 pl-2 pr-4">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-pink-300 via-pink-500 to-purple-600 text-white shadow-[0_0_16px_rgba(244,114,182,0.55)]">
          <Heart className="h-4 w-4 fill-white/90" strokeWidth={2.2} />
        </span>
        <div className="leading-none">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-base font-bold tracking-wider text-white sm:text-lg">
              {APP_BRAND}
            </h1>
            <span className="hidden items-center gap-1 rounded-full bg-gradient-to-r from-pink-500/80 to-fuchsia-600/80 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-white sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              Voice Live
            </span>
          </div>
          <p className="mt-0.5 hidden text-[10px] font-semibold tracking-wide text-pink-100/80 sm:block">
            Your AI Companion
          </p>
        </div>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggleVoice}
          aria-pressed={!voiceEnabled}
          aria-label={voiceEnabled ? 'Mute voice' : 'Unmute voice'}
          title={voiceEnabled ? 'Voice On (click to mute)' : 'Voice Muted'}
          className={`glass-panel flex h-10 w-10 items-center justify-center rounded-full transition ${
            voiceEnabled
              ? 'text-pink-100 hover:border-pink-300/60 hover:bg-purple-950/75'
              : 'border-rose-400/50 bg-rose-950/70 text-rose-200 hover:bg-rose-900/75'
          }`}
        >
          {voiceEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
        </button>

        <button
          ref={triggerRef}
          type="button"
          {...triggerPopoverProps}
          aria-label={`Language: ${selectedLanguage.label}`}
          className="glass-panel flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-white hover:border-pink-300/60 hover:bg-purple-950/75 sm:px-3.5 sm:text-sm"
        >
          <Globe className="h-4 w-4 text-pink-300" />
          <span className="hidden sm:inline">{selectedLanguage.nativeLabel}</span>
          <span className="sm:hidden">{selectedLanguage.shortCode}</span>
          <ChevronDown className="h-3.5 w-3.5 text-pink-200/75" />
        </button>

        <div
          ref={popoverRef}
          id={popoverId}
          {...popoverElementProps}
          className="lang-popover"
          aria-label="Choose recognition language"
        >
          <div className="px-2.5 pb-1.5 pt-1 text-[10px] font-extrabold uppercase tracking-widest text-pink-300">
            Language & Tanglish
          </div>
          <ul className="space-y-0.5">
            {SUPPORTED_LANGUAGES.map((lang) => {
              const active = lang.code === selectedLanguage.code;
              return (
                <li key={lang.code}>
                  <button
                    type="button"
                    onClick={() => handleLanguagePick(lang.code)}
                    className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm transition ${
                      active
                        ? 'bg-gradient-to-r from-pink-500/30 to-purple-500/30 text-white ring-1 ring-pink-300/50'
                        : 'text-pink-50/90 hover:bg-white/10'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2 font-bold">
                        <span>{lang.nativeLabel}</span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-pink-200">
                          {lang.shortCode}
                        </span>
                      </div>
                      <div className="text-[11px] text-pink-100/65">{lang.label}</div>
                    </div>
                    {active && <Check className="h-4 w-4 text-pink-300" />}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="mt-1.5 border-t border-white/10 px-2.5 pb-1 pt-2 text-[10px] leading-snug text-pink-100/70">
            Repeat Mode records raw audio so Tamil, English & Tanglish replay 100% faithfully in cartoon tone.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          className="glass-panel flex h-10 w-10 items-center justify-center rounded-full text-pink-100 hover:border-pink-300/60 hover:bg-purple-950/75"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </motion.header>
  );
}
