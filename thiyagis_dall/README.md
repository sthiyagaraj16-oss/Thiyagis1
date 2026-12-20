# THIYAGIS — Interactive AI Companion

A Talking Tom-inspired animated AI companion with **real voice-tone-shifting Repeat Mode** (Tamil, English & Tanglish), **rebuilt continuous Web Speech API recognition**, **secure Node/Express backend (.env)**, and a **dreamy pink/purple/violet cherry-blossom glassmorphism UI**.

## Key Features

- **Voice Recognition Overhaul (`src/services/speechRecognitionService.ts`)**:
  - `continuous = true` + 2.1s pause-grace endpointing so long sentences and mid-sentence pauses never get cut short.
  - Eliminated the pre-`start()` `getUserMedia` + `track.stop()` contention race that dropped opening syllables and triggered device lockouts.
  - Rebuilds & deduplicates transcripts from `event.results` across segments and auto-restarts so Android/mobile Chrome never emits repeated phrases or loses previously spoken words.
  - Single-instance lock (`sessionSeq`) prevents overlapping recognition instances.
  - Clear 5-state machine: `idle`, `listening`, `processing`, `recognized`, `error` — never sends incomplete interim fragments to the AI backend.
  - Supports **Tanglish**, **English (`en-IN`)**, **Tamil (`ta-IN`)**, **Telugu (`te-IN`)**, **Malayalam (`ml-IN`)**, **Hindi (`hi-IN`)**, and **Japanese (`ja-JP`)**.
- **True Talking Tom Raw Audio Repeat Mode (`src/services/audioRepeatService.ts`)**:
  - Uses `MediaRecorder` with noise suppression, echo cancellation, and auto gain control to record your **actual voice** (Tamil, English, Tanglish, jokes, singing — zero STT errors!).
  - Replays it back via Web Audio API shifted into **Cute** (`1.32x`), **Chipmunk High** (`1.54x`), **Playful Buddy** (`1.18x`), or **Funny Deep** (`0.78x`) tone with live `AnalyserNode` RMS mouth lip-sync!
  - Also includes a real `/api/voice/transcribe` fallback for `MediaRecorder` blobs when Web Speech API is unavailable and a cloud STT key (`OPENAI_API_KEY` + `STT_PROVIDER=openai`) is configured in `.env`.
- **Secure Backend & `.env` (`server/index.ts`)**:
  - `GET /api/health` — honestly reports configuration status without leaking secrets.
  - `POST /api/chat` & `POST /api/conversation` — supports `GEMINI_API_KEY` or `OPENAI_API_KEY` with Tamil, English & Tanglish instructions and memory.
  - `POST /api/voice/tts` — server-side proxy for `VOICE_API_KEY` (only forwards once `VOICE_PROVIDER` is explicitly set to `elevenlabs` or `openai` in `.env`).
  - `POST /api/voice/transcribe` — server-side Whisper fallback for `MediaRecorder` audio.
- **Choreographed Animated THIYAGIS & Romantic Glass UI**:
  - Clean cherry-blossom twilight background (`public/assets/romantic-background.jpg`) with floating neon pink hearts, falling sakura petals, and violet-plum glassmorphism (forest trail remains switchable in Settings!).
  - Dynamic multi-pose acting across all 9 studio-rendered sprites (`idle`, `talk-mid`, `talk-open`, `blink`, `listening`, `thinking`, `happy`, `surprised`, `sad`), live volume-reactive microphone halo, squash-stretch bounce, and interactive touch hotspots.

## Running Frontend & Backend

1. Fill in your LLM API key (and confirm `VOICE_PROVIDER` + `VOICE_ID` if using your `VOICE_API_KEY` for cloud TTS) inside `.env` (gitignored).
2. Run the backend (Terminal 1):
   ```bash
   npm run server
   ```
3. Run the frontend (Terminal 2):
   ```bash
   npm run dev
   ```
   Open `http://127.0.0.1:5173` in Chrome or Edge.

## Typecheck & Build

```bash
npm run typecheck
npm run build
```
