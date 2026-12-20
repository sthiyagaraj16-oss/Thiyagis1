import { textToSpeechService, type TtsSpeakResult } from './textToSpeechService';
import type {
  ServiceStatusError,
  SupportedLanguageCode,
} from '../types/companion';

export interface RepeatOptions {
  text: string;
  language: SupportedLanguageCode;
  rate: number;
  pitch: number;
  volume: number;
  voiceUri?: string;
  speakOutLoud: boolean;
  onStart?: () => void;
  onBoundary?: (energy: number) => void;
  onEnd?: () => void;
}

export interface RepeatResult {
  ok: boolean;
  repeatedText?: string;
  usedVoiceName?: string;
  localeMatched?: boolean;
  error?: ServiceStatusError;
}

/**
 * Talking Tom Repeat Mode service.
 * Echoes the exact recognized or typed phrase back verbatim without altering its
 * wording or meaning, using the cute cartoon TTS adapter and live mouth sync.
 */
export const repeatService = {
  async repeatUtterance(options: RepeatOptions): Promise<RepeatResult> {
    const exactText = options.text.trim();
    if (!exactText) {
      return {
        ok: false,
        error: {
          code: 'EMPTY_INPUT',
          message: 'Please say or type something for Thiyagis to repeat!',
          recoverable: true,
        },
      };
    }

    if (!options.speakOutLoud) {
      return {
        ok: true,
        repeatedText: exactText,
      };
    }

    // Playful Talking-Tom style lift while staying clear & intelligible
    const cartoonRate = Math.min(1.45, Math.max(0.65, options.rate));
    const cartoonPitch = Math.min(1.6, Math.max(0.75, options.pitch));

    const result: TtsSpeakResult = await textToSpeechService.speak({
      text: exactText,
      language: options.language,
      rate: cartoonRate,
      pitch: cartoonPitch,
      volume: options.volume,
      voiceUri: options.voiceUri,
      onStart: options.onStart,
      onBoundary: options.onBoundary,
      onEnd: options.onEnd,
    });

    if (result.error) {
      return {
        ok: false,
        repeatedText: exactText,
        error: result.error,
      };
    }

    return {
      ok: true,
      repeatedText: exactText,
      usedVoiceName: result.usedVoiceName,
      localeMatched: result.localeMatched,
    };
  },

  stop() {
    textToSpeechService.stop();
  },
};
