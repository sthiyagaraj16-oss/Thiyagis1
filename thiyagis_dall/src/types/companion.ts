export type CompanionMode = 'repeat' | 'conversation';

export type SupportedLanguageCode =
  | 'tanglish'
  | 'en-IN'
  | 'ta-IN'
  | 'te-IN'
  | 'ml-IN'
  | 'hi-IN'
  | 'ja-JP';

export interface LanguageOption {
  code: SupportedLanguageCode;
  recognitionLocale: string;
  label: string;
  nativeLabel: string;
  shortCode: string;
  welcomeHint: string;
  speechNote: string;
}

export type AnimationState =
  | 'IDLE'
  | 'LISTENING'
  | 'THINKING'
  | 'SPEAKING'
  | 'HAPPY'
  | 'SURPRISED'
  | 'SAD';

export type MicState =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'recognized'
  | 'error';

export type TouchZone = 'head' | 'nose' | 'face' | 'glasses' | 'badge' | 'body';

export type RenderMode = 'animated' | 'reference';

export type BackdropTheme = 'romantic' | 'forest';

export type CartoonTonePreset =
  | 'crazy-men'
  | 'cool-men'
  | 'hyper-men'
  | 'robot-men'
  | 'chipmunk'
  | 'cute';

export type ServiceErrorCode =
  | 'STAGE_NOT_IMPLEMENTED'
  | 'MIC_PERMISSION_DENIED'
  | 'STT_UNSUPPORTED'
  | 'TTS_UNAVAILABLE'
  | 'NETWORK_ERROR'
  | 'API_FAILURE'
  | 'EMPTY_INPUT'
  | 'RECOGNITION_TIMEOUT'
  | 'AUDIO_PLAYBACK_FAILED'
  | 'LLM_KEY_MISSING'
  | 'STT_PROVIDER_UNCONFIGURED';

export interface ServiceStatusError {
  code: ServiceErrorCode;
  message: string;
  recoverable: boolean;
}

export interface SpeechBubbleMessage {
  id: string;
  speaker: 'thiyagis' | 'user' | 'system';
  text: string;
  caption?: string;
  badge?: string;
  timestamp: number;
}

export interface CompanionSettings {
  renderMode: RenderMode;
  backdrop: BackdropTheme;
  showHearts: boolean;
  showPetals: boolean;
  autoAnalyze: boolean;
  sunMotes: boolean;
  parallaxStrength: number; // 0 to 1
  readabilityScrim: boolean;
  voiceEnabled: boolean;
  autoRestartMic: boolean;
  repeatAudioMode: 'audio-pitch' | 'tts';
  voiceTone: CartoonTonePreset;
  speechRate: number; // 0.6 to 1.5
  speechPitch: number; // 0.7 to 1.6
  speechVolume: number; // 0 to 1
  preferredVoiceUri: string;
}

export interface AnimationFrameTargets {
  headRotX: number;
  headRotY: number;
  headRotZ: number;
  torsoRotX: number;
  torsoRotY: number;
  torsoRotZ: number;
  torsoPosY: number;
  torsoPosZ: number;
  leftShoulderRotX: number;
  leftShoulderRotZ: number;
  leftElbowRotX: number;
  rightShoulderRotX: number;
  rightShoulderRotZ: number;
  rightElbowRotX: number;
  eyebrowLeftY: number;
  eyebrowRightY: number;
  eyebrowLeftRotZ: number;
  eyebrowRightRotZ: number;
  eyeOpenLeft: number;
  eyeOpenRight: number;
  pupilScale: number;
  mouthOpen: number;
  mouthWidth: number;
  mouthSmile: number; // -1 sad .. 0 neutral .. +1 happy
  mouthSkew: number;
  cheekBlush: number;
  showListeningHalo: boolean;
  showThinkingOrbits: boolean;
}

export interface StageRoadmapItem {
  stage: number;
  title: string;
  status: 'active' | 'planned';
  summary: string;
}
