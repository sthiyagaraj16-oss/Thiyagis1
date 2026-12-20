import type {
  AnimationState,
  CartoonTonePreset,
  CompanionSettings,
  LanguageOption,
  MicState,
  StageRoadmapItem,
} from '../types/companion';

export const APP_BRAND = 'THIYAGIS';

export const ROMANTIC_BACKGROUND_URL = '/assets/romantic-background.jpg';
export const FOREST_BACKGROUND_URL = '/assets/forest-background.jpg';
export const MASCOT_REFERENCE_URL = '/assets/thiyagis-reference.jpg';
export const CHARACTER_MODEL_URL = '/models/thiyagis.glb';

export const WELCOME_MESSAGE =
  "Heyyy! I'm Thiyagis! Your little AI buddy. Come on, let's talk!";

export const DEFAULT_SETTINGS: CompanionSettings = {
  renderMode: 'animated',
  backdrop: 'romantic',
  showHearts: true,
  showPetals: true,
  autoAnalyze: true,
  sunMotes: true,
  parallaxStrength: 0.3,
  readabilityScrim: true,
  voiceEnabled: true,
  autoRestartMic: false,
  repeatAudioMode: 'audio-pitch',
  voiceTone: 'crazy-men',
  speechRate: 1.08,
  speechPitch: 0.88,
  speechVolume: 0.95,
  preferredVoiceUri: '',
};

export const CARTOON_TONE_PRESETS: Record<
  CartoonTonePreset,
  {
    label: string;
    shortLabel: string;
    emoji: string;
    playbackRate: number;
    desc: string;
    bassGainDb: number;
    midGainDb: number;
    highGainDb: number;
    drive: number;
    echoMix: number;
    ringModHz: number;
  }
> = {
  'crazy-men': {
    label: 'Crazy Men',
    shortLabel: 'Crazy Men',
    emoji: '🔥',
    playbackRate: 0.84,
    desc: 'Bold deep crazy guy voice with punch & echo',
    bassGainDb: 8,
    midGainDb: 4.5,
    highGainDb: 2.5,
    drive: 16,
    echoMix: 0.22,
    ringModHz: 0,
  },
  'cool-men': {
    label: 'Cool Men',
    shortLabel: 'Cool Men',
    emoji: '😎',
    playbackRate: 0.88,
    desc: 'Smooth deep natural male voice',
    bassGainDb: 6,
    midGainDb: 2.5,
    highGainDb: 1.5,
    drive: 0,
    echoMix: 0.08,
    ringModHz: 0,
  },
  'hyper-men': {
    label: 'Hyper Funny',
    shortLabel: 'Hyper',
    emoji: '⚡',
    playbackRate: 1.18,
    desc: 'Wild fast comedy voice with slapback echo',
    bassGainDb: 2,
    midGainDb: 4,
    highGainDb: 4,
    drive: 10,
    echoMix: 0.2,
    ringModHz: 0,
  },
  'robot-men': {
    label: 'Robot Bro',
    shortLabel: 'Robot',
    emoji: '🤖',
    playbackRate: 0.86,
    desc: 'Deep metallic sci-fi robot male voice',
    bassGainDb: 5,
    midGainDb: 3,
    highGainDb: 3,
    drive: 8,
    echoMix: 0.14,
    ringModHz: 54,
  },
  chipmunk: {
    label: 'Chipmunk',
    shortLabel: 'High',
    emoji: '🐿️',
    playbackRate: 1.48,
    desc: 'Classic squeaky high Talking Tom voice',
    bassGainDb: -4,
    midGainDb: 2,
    highGainDb: 5,
    drive: 0,
    echoMix: 0.05,
    ringModHz: 0,
  },
  cute: {
    label: 'Cute Buddy',
    shortLabel: 'Cute',
    emoji: '✨',
    playbackRate: 1.26,
    desc: 'Friendly light cartoon tone',
    bassGainDb: -1,
    midGainDb: 1.5,
    highGainDb: 3.5,
    drive: 0,
    echoMix: 0.05,
    ringModHz: 0,
  },
};

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  {
    code: 'tanglish',
    recognitionLocale: 'en-IN',
    label: 'Tanglish (Tamil + English)',
    nativeLabel: 'Tanglish',
    shortCode: 'TN/EN',
    welcomeHint: 'Ready for Tanglish, Tamil & English!',
    speechNote:
      'Repeat Mode captures raw audio so Tanglish replays 100% accurately! AI Chat understands Tanglish via the backend LLM; browser STT uses en-IN as its base locale.',
  },
  {
    code: 'en-IN',
    recognitionLocale: 'en-IN',
    label: 'English (India)',
    nativeLabel: 'English',
    shortCode: 'EN',
    welcomeHint: 'Ready in English (en-IN)',
    speechNote: 'Best supported in Chrome, Edge, and Safari.',
  },
  {
    code: 'ta-IN',
    recognitionLocale: 'ta-IN',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    shortCode: 'TA',
    welcomeHint: 'தமிழில் பேசத் தயார் (ta-IN)',
    speechNote:
      'Browser recognition supports Tamil in Chrome/Edge. Repeat Mode replays your exact Tamil voice directly in cartoon tone.',
  },
  {
    code: 'te-IN',
    recognitionLocale: 'te-IN',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    shortCode: 'TE',
    welcomeHint: 'తెలుగులో మాట్లాడటానికి సిద్ధం (te-IN)',
    speechNote: 'Browser voice & recognition quality vary by OS and browser.',
  },
  {
    code: 'ml-IN',
    recognitionLocale: 'ml-IN',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം',
    shortCode: 'ML',
    welcomeHint: 'മലയാളത്തിൽ സംസാരിക്കാൻ തയ്യാർ (ml-IN)',
    speechNote: 'Browser voice & recognition quality vary by OS and browser.',
  },
  {
    code: 'hi-IN',
    recognitionLocale: 'hi-IN',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    shortCode: 'HI',
    welcomeHint: 'हिन्दी में बात करने के लिए तैयार (hi-IN)',
    speechNote: 'Good support on Chrome/Edge; check installed OS voices.',
  },
  {
    code: 'ja-JP',
    recognitionLocale: 'ja-JP',
    label: 'Japanese',
    nativeLabel: '日本語',
    shortCode: 'JA',
    welcomeHint: '日本語でお話する準備OK (ja-JP)',
    speechNote: 'Widely supported on modern desktop and mobile browsers.',
  },
];

export const MIC_STATE_META: Record<MicState, { label: string; color: string }> = {
  idle: { label: 'Ready', color: '#f472b6' },
  listening: { label: 'Listening', color: '#38bdf8' },
  processing: { label: 'Processing', color: '#fbbf24' },
  recognized: { label: 'Recognized', color: '#4ade80' },
  error: { label: 'Mic Issue', color: '#fb7185' },
};

export const ANIMATION_STATE_META: Record<
  AnimationState,
  { label: string; badge: string; shortDesc: string; accent: string }
> = {
  IDLE: {
    label: 'Idle',
    badge: 'Relaxed',
    shortDesc: 'Breathing, blinking & looking around',
    accent: '#c4b5fd',
  },
  LISTENING: {
    label: 'Listening',
    badge: 'Listening…',
    shortDesc: 'Attentive tilt, catching every word',
    accent: '#38bdf8',
  },
  THINKING: {
    label: 'Analyzing',
    badge: 'Analyzing…',
    shortDesc: 'Thinking & examining your question',
    accent: '#f472b6',
  },
  SPEAKING: {
    label: 'Speaking',
    badge: 'Speaking',
    shortDesc: 'Dynamic lip-sync & cartoon gestures',
    accent: '#fb7185',
  },
  HAPPY: {
    label: 'Happy',
    badge: 'Happy!',
    shortDesc: 'Joyful wave & playful hop',
    accent: '#a3e635',
  },
  SURPRISED: {
    label: 'Surprised',
    badge: 'Whoa!',
    shortDesc: 'Wide eyes & startled jump',
    accent: '#fbbf24',
  },
  SAD: {
    label: 'Sad',
    badge: 'Aw…',
    shortDesc: 'Gentle empathetic expression',
    accent: '#818cf8',
  },
};

export const STAGE_ROADMAP: StageRoadmapItem[] = [
  {
    stage: 1,
    title: 'Dreamy Backdrop, HD Animated Thiyagis & Glass UI',
    status: 'active',
    summary: 'Cherry blossom twilight scene, floating hearts, petals, 9 studio poses & touch actions.',
  },
  {
    stage: 2,
    title: 'Continuous Voice Recognition & Tanglish Support',
    status: 'active',
    summary: 'Deduplicated Web Speech API, pause-grace timing, auto-restart & 5 clear mic states.',
  },
  {
    stage: 3,
    title: 'Talking Tom Audio-Capture Repeat Mode',
    status: 'active',
    summary: 'Records real voice (Tamil/English/Tanglish) & replays pitch-shifted with live RMS lip-sync!',
  },
  {
    stage: 4,
    title: 'Secure Node/Express AI & Voice Proxy (.env)',
    status: 'active',
    summary: 'Add GEMINI_API_KEY or OPENAI_API_KEY in .env and run `npm run server` for AI Chat.',
  },
  {
    stage: 5,
    title: 'Cartoon TTS & Cloud Voice Adapter',
    status: 'active',
    summary: 'Browser SpeechSynthesis + server /api/voice/tts proxy keeping VOICE_API_KEY secret.',
  },
  {
    stage: 6,
    title: 'Optional Rigged GLB Model & Whisper STT',
    status: 'planned',
    summary: 'Drop a rigged model at public/models/thiyagis.glb or enable cloud Whisper fallback.',
  },
];
