import { CARTOON_TONE_PRESETS } from '../config/companionConfig';
import type {
  CartoonTonePreset,
  ServiceStatusError,
  SupportedLanguageCode,
} from '../types/companion';

export interface AudioRecordingCallbacks {
  onLevel?: (level: number) => void;
  onStart?: () => void;
  onStop?: (blob: Blob, mimeType: string) => void;
  onError?: (error: ServiceStatusError) => void;
}

export interface PlaybackCallbacks {
  onStart?: () => void;
  onAmplitude?: (level: number) => void;
  onEnd?: () => void;
}

let mediaRecorder: MediaRecorder | null = null;
let micStream: MediaStream | null = null;
let meterCtx: AudioContext | null = null;
let meterRaf = 0;
let autoSilenceTimer: number | null = null;
let recordingChunks: BlobPart[] = [];
let recordedMimeType = 'audio/webm';
let playbackCtx: AudioContext | null = null;
let playbackSource: AudioBufferSourceNode | null = null;
let playbackRaf = 0;

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported?.(type)) {
      return type;
    }
  }
  return '';
}

function cleanupRecorderResources() {
  if (meterRaf) {
    window.cancelAnimationFrame(meterRaf);
    meterRaf = 0;
  }
  if (autoSilenceTimer !== null) {
    window.clearTimeout(autoSilenceTimer);
    autoSilenceTimer = null;
  }
  if (meterCtx) {
    void meterCtx.close().catch(() => {});
    meterCtx = null;
  }
  if (micStream) {
    micStream.getTracks().forEach((track) => track.stop());
    micStream = null;
  }
  mediaRecorder = null;
}

export function isMediaRecorderSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined'
  );
}

/**
 * Starts real microphone audio capture with browser noise suppression & echo cancellation.
 * Used directly by TRUE Talking Tom Audio Repeat Mode (captures Tamil, English, Tanglish,
 * laughter, or singing verbatim!) and as the audio capture layer for configured cloud STT.
 */
export async function startAudioCapture(
  callbacks: AudioRecordingCallbacks,
  options?: { autoStopOnSilence?: boolean; silenceMs?: number; maxDurationMs?: number },
): Promise<boolean> {
  if (!isMediaRecorderSupported()) {
    callbacks.onError?.({
      code: 'STT_UNSUPPORTED',
      message: 'Audio recording (MediaRecorder) is unavailable in this browser.',
      recoverable: true,
    });
    return false;
  }

  stopAudioCapture(false);
  stopCartoonAudioPlayback();

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    micStream = stream;

    const mimeType = pickSupportedMimeType();
    recordedMimeType = mimeType || 'audio/webm';
    recordingChunks = [];

    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType })
      : new MediaRecorder(stream);

    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        recordingChunks.push(ev.data);
      }
    };

    recorder.onstop = () => {
      const mime = recorder.mimeType || recordedMimeType;
      const blob = new Blob(recordingChunks, { type: mime });
      const hadChunks = recordingChunks.length > 0 && blob.size > 1400;
      recordingChunks = [];
      cleanupRecorderResources();
      if (hadChunks) {
        callbacks.onStop?.(blob, mime);
      } else {
        callbacks.onError?.({
          code: 'EMPTY_INPUT',
          message: 'That clip was very short or quiet. Tap the mic and speak clearly!',
          recoverable: true,
        });
      }
    };

    recorder.onerror = () => {
      cleanupRecorderResources();
      callbacks.onError?.({
        code: 'AUDIO_PLAYBACK_FAILED',
        message: 'Microphone recording was interrupted. Please try again!',
        recoverable: true,
      });
    };

    mediaRecorder = recorder;
    recorder.start(120);
    callbacks.onStart?.();

    // Real-time RMS volume monitor + smart silence endpointing
    const AudioCtx =
      window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      meterCtx = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      let heardSpeech = false;
      const startedAt = performance.now();
      const silenceMs = options?.silenceMs ?? 2200;
      const maxDurationMs = options?.maxDurationMs ?? 20000;

      let lastLoudAt = startedAt;

      const monitor = (now: number) => {
        if (!mediaRecorder || mediaRecorder.state !== 'recording') return;
        analyser.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i += 1) {
          const v = (data[i] - 128) / 128;
          sumSq += v * v;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const level = Math.min(1, rms * 7.8);
        callbacks.onLevel?.(level);

        // Sensitive threshold so soft laptop & mobile voices trigger reliably
        if (level > 0.1) {
          heardSpeech = true;
          lastLoudAt = now;
        }

        const elapsed = now - startedAt;
        if (elapsed > maxDurationMs) {
          stopAudioCapture(true);
          return;
        }
        if (options?.autoStopOnSilence && heardSpeech && now - lastLoudAt > silenceMs) {
          if (elapsed < 450) {
            // Keep brief accidental clicks from prematurely closing
            meterRaf = window.requestAnimationFrame(monitor);
            return;
          }
          stopAudioCapture(true);
          return;
        }
        if (options?.autoStopOnSilence && !heardSpeech && elapsed > 9500) {
          stopAudioCapture(false);
          callbacks.onError?.({
            code: 'RECOGNITION_TIMEOUT',
            message: 'No voice detected! Move slightly closer to the mic and speak clearly.',
            recoverable: true,
          });
          return;
        }

        meterRaf = window.requestAnimationFrame(monitor);
      };
      meterRaf = window.requestAnimationFrame(monitor);
    }

    return true;
  } catch (err) {
    cleanupRecorderResources();
    const isDenied =
      err instanceof DOMException &&
      (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError');
    callbacks.onError?.({
      code: 'MIC_PERMISSION_DENIED',
      message: isDenied
        ? 'Microphone permission was denied. Allow mic access in your browser address bar and try again!'
        : 'Could not access microphone. Check your audio input device or use text input!',
      recoverable: true,
    });
    return false;
  }
}

export function stopAudioCapture(commit = true): void {
  if (!mediaRecorder) {
    cleanupRecorderResources();
    return;
  }
  const recorder = mediaRecorder;
  if (!commit) {
    recorder.onstop = null;
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch {
      // Ignore
    }
    recordingChunks = [];
    cleanupRecorderResources();
    return;
  }
  try {
    if (recorder.state !== 'inactive') recorder.stop();
  } catch {
    cleanupRecorderResources();
  }
}

export function isCapturingAudio(): boolean {
  return Boolean(mediaRecorder && mediaRecorder.state === 'recording');
}

function makeSaturationCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const k = Math.max(0.01, amount);
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((Math.PI + k) * x) / (Math.PI + k * Math.abs(x));
  }
  return curve;
}

/**
 * Plays back the user's real recorded audio (Tamil, English, Tanglish, anything!)
 * through a studio Web Audio API FX chain supporting Crazy Men (deep punchy + grit + echo),
 * Cool Men, Hyper Funny, Robot Bro (ring-modulator), Chipmunk, and Cute presets,
 * while streaming real-time RMS amplitude to THIYAGIS's lip-sync engine!
 */
export async function playCartoonShiftedAudio(
  blob: Blob,
  tone: CartoonTonePreset,
  volume: number,
  callbacks: PlaybackCallbacks,
): Promise<ServiceStatusError | null> {
  stopCartoonAudioPlayback();

  const AudioCtx =
    window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    return {
      code: 'AUDIO_PLAYBACK_FAILED',
      message: 'Web Audio API is unavailable in this browser.',
      recoverable: true,
    };
  }

  try {
    const ctx = new AudioCtx();
    playbackCtx = ctx;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    const preset = CARTOON_TONE_PRESETS[tone];
    source.playbackRate.value = preset.playbackRate;

    // 1. Clean high-pass + 3-band EQ tuned for bold male punch or cartoon brightness
    const highPass = ctx.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = preset.playbackRate < 0.95 ? 55 : 150;

    const bassShelf = ctx.createBiquadFilter();
    bassShelf.type = 'lowshelf';
    bassShelf.frequency.value = 165;
    bassShelf.gain.value = preset.bassGainDb;

    const midPeak = ctx.createBiquadFilter();
    midPeak.type = 'peaking';
    midPeak.frequency.value = 1750;
    midPeak.Q.value = 1.1;
    midPeak.gain.value = preset.midGainDb;

    const highShelf = ctx.createBiquadFilter();
    highShelf.type = 'highshelf';
    highShelf.frequency.value = 3400;
    highShelf.gain.value = preset.highGainDb;

    source.connect(highPass);
    highPass.connect(bassShelf);
    bassShelf.connect(midPeak);
    midPeak.connect(highShelf);

    let chainEnd: AudioNode = highShelf;

    // 2. Optional warm comic grit / crazy drive (WaveShaperNode)
    if (preset.drive > 0) {
      const shaper = ctx.createWaveShaper();
      shaper.curve = makeSaturationCurve(preset.drive);
      shaper.oversample = '2x';
      chainEnd.connect(shaper);
      chainEnd = shaper;
    }

    // 3. Optional metallic Robot ring-modulator
    let ringOsc: OscillatorNode | null = null;
    if (preset.ringModHz > 0) {
      const modGain = ctx.createGain();
      modGain.gain.value = 0.5;
      ringOsc = ctx.createOscillator();
      ringOsc.type = 'sine';
      ringOsc.frequency.value = preset.ringModHz;
      const depth = ctx.createGain();
      depth.gain.value = 0.5;
      ringOsc.connect(depth);
      depth.connect(modGain.gain);
      chainEnd.connect(modGain);
      chainEnd = modGain;
      ringOsc.start();
    }

    // 4. Master output bus with punchy dynamics compressor
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 4.5;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.14;

    const masterGain = ctx.createGain();
    masterGain.gain.value = Math.max(0, Math.min(1.5, volume * 1.25));

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;

    // Dry path
    chainEnd.connect(compressor);

    // 5. Optional tight slapback echo (makes Crazy Men sound BIG & theatrical!)
    if (preset.echoMix > 0) {
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = tone === 'crazy-men' ? 0.072 : 0.09;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.22;
      const wet = ctx.createGain();
      wet.gain.value = preset.echoMix;

      chainEnd.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(wet);
      wet.connect(compressor);
    }

    compressor.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    playbackSource = source;
    callbacks.onStart?.();

    const samples = new Uint8Array(analyser.frequencyBinCount);
    let stopped = false;

    const driveLipSync = () => {
      if (stopped || !playbackCtx) return;
      analyser.getByteTimeDomainData(samples);
      let sum = 0;
      for (let i = 0; i < samples.length; i += 1) {
        const d = (samples[i] - 128) / 128;
        sum += d * d;
      }
      const rms = Math.sqrt(sum / samples.length);
      callbacks.onAmplitude?.(Math.min(1, rms * 5.8));
      playbackRaf = window.requestAnimationFrame(driveLipSync);
    };
    playbackRaf = window.requestAnimationFrame(driveLipSync);

    return await new Promise<ServiceStatusError | null>((resolve) => {
      source.onended = () => {
        stopped = true;
        if (ringOsc) {
          try {
            ringOsc.stop();
          } catch {
            // Ignore
          }
        }
        // Let the brief slapback echo ring out naturally (~180ms) before closing ctx
        window.setTimeout(() => {
          stopCartoonAudioPlayback();
          callbacks.onEnd?.();
          resolve(null);
        }, preset.echoMix > 0 ? 190 : 20);
      };
      source.start(0);
    });
  } catch {
    stopCartoonAudioPlayback();
    callbacks.onEnd?.();
    return {
      code: 'AUDIO_PLAYBACK_FAILED',
      message: 'Could not decode or play recorded audio. Try speaking again!',
      recoverable: true,
    };
  }
}

export function stopCartoonAudioPlayback(): void {
  if (playbackRaf) {
    window.cancelAnimationFrame(playbackRaf);
    playbackRaf = 0;
  }
  if (playbackSource) {
    playbackSource.onended = null;
    try {
      playbackSource.stop();
    } catch {
      // Ignore already stopped
    }
    playbackSource = null;
  }
  if (playbackCtx) {
    void playbackCtx.close().catch(() => {});
    playbackCtx = null;
  }
}

/**
 * Optional backend STT fallback: posts a recorded audio blob to /api/voice/transcribe.
 * Never pretends MediaRecorder itself transcribes speech — returns an honest error
 * if no backend STT provider (e.g. OPENAI_API_KEY) is configured.
 */
export async function transcribeViaBackend(
  blob: Blob,
  mimeType: string,
  language: SupportedLanguageCode,
): Promise<{ ok: boolean; transcript?: string; error?: ServiceStatusError }> {
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    const audioBase64 = btoa(binary);

    const response = await fetch('/api/voice/transcribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64, mimeType, language }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      ok?: boolean;
      transcript?: string;
      code?: string;
      error?: string;
    };

    if (!response.ok || !data.ok) {
      return {
        ok: false,
        error: {
          code: data.code === 'STT_PROVIDER_UNCONFIGURED' ? 'STT_PROVIDER_UNCONFIGURED' : 'API_FAILURE',
          message:
            data.error ??
            'Cloud STT fallback is not configured in the backend .env file.',
          recoverable: true,
        },
      };
    }

    return { ok: true, transcript: data.transcript ?? '' };
  } catch {
    return {
      ok: false,
      error: {
        code: 'NETWORK_ERROR',
        message: 'Could not reach backend /api/voice/transcribe. Start `npm run server` or use Chrome Web Speech API.',
        recoverable: true,
      },
    };
  }
}
