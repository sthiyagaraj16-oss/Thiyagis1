import type {
  AnimationFrameTargets,
  AnimationState,
  TouchZone,
} from '../types/companion';

export interface TouchReactionResult {
  state: AnimationState;
  durationMs: number;
  message: string;
  caption: string;
}

export interface LocalReactionAnalysis {
  reactionState: AnimationState;
  analyzeDurationMs: number;
  reactDurationMs: number;
  moodLabel: string;
  bubbleText: string;
  caption: string;
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function getBlinkAmount(timeSec: number, state: AnimationState): number {
  if (state === 'SURPRISED') return 0;
  const cycle = timeSec % 4.3;
  if (cycle > 4.08 && cycle < 4.24) {
    const p = (cycle - 4.08) / 0.16;
    return Math.sin(p * Math.PI);
  }
  // Occasional double blink
  const slowCycle = timeSec % 11.7;
  if (slowCycle > 11.45 && slowCycle < 11.58) {
    const p = (slowCycle - 11.45) / 0.13;
    return Math.sin(p * Math.PI);
  }
  return 0;
}

/**
 * Computes frame-by-frame pose, gesture, and facial expression targets
 * for the procedural stylized 3D THIYAGIS character (or a future rigged GLB).
 */
export function computeAnimationTargets(
  state: AnimationState,
  timeSec: number,
  pointerX: number,
  pointerY: number,
  parallaxStrength: number,
  speakingEnergy = 0.65,
): AnimationFrameTargets {
  const px = pointerX * parallaxStrength;
  const py = pointerY * parallaxStrength;
  const breathe = Math.sin(timeSec * 1.9);
  const breatheSlow = Math.sin(timeSec * 0.95);
  const blink = getBlinkAmount(timeSec, state);

  const base: AnimationFrameTargets = {
    headRotX: -py * 0.18 + Math.sin(timeSec * 0.8) * 0.025,
    headRotY: px * 0.34 + Math.sin(timeSec * 0.55) * 0.06,
    headRotZ: Math.sin(timeSec * 0.7) * 0.035,
    torsoRotX: 0.01 + breathe * 0.012,
    torsoRotY: px * 0.1 + breatheSlow * 0.02,
    torsoRotZ: Math.sin(timeSec * 0.65) * 0.015,
    torsoPosY: breathe * 0.016,
    torsoPosZ: 0,
    leftShoulderRotX: -0.58 + breathe * 0.025,
    leftShoulderRotZ: 0.18,
    leftElbowRotX: -1.18 + breathe * 0.03,
    rightShoulderRotX: -0.58 + breathe * 0.025,
    rightShoulderRotZ: -0.18,
    rightElbowRotX: -1.18 + breathe * 0.03,
    eyebrowLeftY: 0,
    eyebrowRightY: 0,
    eyebrowLeftRotZ: 0,
    eyebrowRightRotZ: 0,
    eyeOpenLeft: 1 - blink,
    eyeOpenRight: 1 - blink,
    pupilScale: 1,
    mouthOpen: 0.08,
    mouthWidth: 1,
    mouthSmile: 0.45,
    mouthSkew: 0,
    cheekBlush: 0.38,
    showListeningHalo: false,
    showThinkingOrbits: false,
  };

  switch (state) {
    case 'IDLE': {
      return {
        ...base,
        headRotY: base.headRotY + Math.sin(timeSec * 0.42) * 0.08,
        mouthSmile: 0.48 + Math.sin(timeSec * 1.1) * 0.04,
      };
    }

    case 'LISTENING': {
      const nod = Math.sin(timeSec * 3.1) * 0.04;
      return {
        ...base,
        headRotX: 0.08 - py * 0.16 + nod,
        headRotY: px * 0.42,
        headRotZ: 0.14 + Math.sin(timeSec * 1.2) * 0.03,
        torsoRotX: 0.07 + breathe * 0.015,
        torsoPosZ: 0.06,
        leftShoulderRotX: -0.78 + Math.sin(timeSec * 2.2) * 0.04,
        leftShoulderRotZ: 0.24,
        leftElbowRotX: -1.32,
        rightShoulderRotX: -0.78 + Math.sin(timeSec * 2.2 + 0.6) * 0.04,
        rightShoulderRotZ: -0.24,
        rightElbowRotX: -1.32,
        eyebrowLeftY: 0.016,
        eyebrowRightY: 0.016,
        eyeOpenLeft: Math.min(1, 1.08 - blink),
        eyeOpenRight: Math.min(1, 1.08 - blink),
        pupilScale: 1.12,
        mouthOpen: 0.14 + Math.sin(timeSec * 2.0) * 0.03,
        mouthSmile: 0.56,
        cheekBlush: 0.45,
        showListeningHalo: true,
      };
    }

    case 'THINKING': {
      // Expressive "analyzing your question" pose: looks upward-right, tilts head,
      // raises right hand toward chin with subtle bobbing while scanning ideas.
      const scan = Math.sin(timeSec * 2.4);
      const microBob = Math.sin(timeSec * 3.8) * 0.025;
      return {
        ...base,
        headRotX: -0.17 + microBob - py * 0.08,
        headRotY: -0.22 + scan * 0.1 + px * 0.16,
        headRotZ: -0.11 + Math.sin(timeSec * 1.5) * 0.04,
        torsoRotX: -0.02 + breathe * 0.01,
        torsoRotY: -0.08 + scan * 0.03,
        torsoPosY: 0.01 + breathe * 0.014,
        leftShoulderRotX: -0.5 + scan * 0.03,
        leftShoulderRotZ: 0.26,
        leftElbowRotX: -1.28,
        // Right hand swings inward & up near chin in classic analyzing gesture
        rightShoulderRotX: -1.04 + microBob * 1.4,
        rightShoulderRotZ: -0.32,
        rightElbowRotX: -1.55 + Math.sin(timeSec * 2.8) * 0.07,
        eyebrowLeftY: 0.022,
        eyebrowRightY: -0.008,
        eyebrowLeftRotZ: 0.14,
        eyebrowRightRotZ: -0.22,
        eyeOpenLeft: (0.88 - blink * 0.7),
        eyeOpenRight: (0.94 - blink * 0.7),
        pupilScale: 0.94,
        mouthOpen: 0.09 + Math.abs(Math.sin(timeSec * 1.8)) * 0.04,
        mouthWidth: 0.76,
        mouthSmile: 0.05,
        mouthSkew: 0.22,
        cheekBlush: 0.34,
        showThinkingOrbits: true,
      };
    }

    case 'SPEAKING': {
      const syllable =
        Math.max(
          0,
          Math.sin(timeSec * 11.5) * 0.55 +
            Math.sin(timeSec * 17.2 + 0.8) * 0.35 +
            Math.sin(timeSec * 6.4) * 0.25,
        ) * speakingEnergy;
      const gesture = Math.sin(timeSec * 4.2);
      return {
        ...base,
        headRotX: 0.03 + Math.sin(timeSec * 5.2) * 0.055 - py * 0.12,
        headRotY: px * 0.28 + Math.sin(timeSec * 2.1) * 0.09,
        headRotZ: Math.sin(timeSec * 3.1) * 0.075,
        torsoRotX: 0.03 + Math.abs(gesture) * 0.02,
        torsoRotY: Math.sin(timeSec * 2.2) * 0.05,
        torsoPosY: Math.abs(Math.sin(timeSec * 4.2)) * 0.018,
        leftShoulderRotX: -0.78 + gesture * 0.18,
        leftShoulderRotZ: 0.34 + Math.sin(timeSec * 3.3) * 0.08,
        leftElbowRotX: -1.16 - gesture * 0.2,
        rightShoulderRotX: -0.82 - gesture * 0.2,
        rightShoulderRotZ: -0.34 - Math.sin(timeSec * 3.7) * 0.08,
        rightElbowRotX: -1.12 + gesture * 0.22,
        eyebrowLeftY: 0.008 + syllable * 0.014,
        eyebrowRightY: 0.008 + syllable * 0.014,
        mouthOpen: 0.18 + Math.min(0.88, syllable * 0.92),
        mouthWidth: 0.9 + Math.sin(timeSec * 8.4) * 0.16,
        mouthSmile: 0.58,
        cheekBlush: 0.48,
      };
    }

    case 'HAPPY': {
      const bounce = Math.abs(Math.sin(timeSec * 5.4));
      return {
        ...base,
        headRotX: -0.04 + bounce * 0.05 - py * 0.1,
        headRotY: px * 0.24 + Math.sin(timeSec * 2.8) * 0.11,
        headRotZ: Math.sin(timeSec * 3.8) * 0.09,
        torsoRotX: -0.02,
        torsoPosY: bounce * 0.048,
        leftShoulderRotX: -1.05 + Math.sin(timeSec * 5.4) * 0.14,
        leftShoulderRotZ: 0.55,
        leftElbowRotX: -1.02,
        rightShoulderRotX: -1.05 - Math.sin(timeSec * 5.4) * 0.14,
        rightShoulderRotZ: -0.55,
        rightElbowRotX: -1.02,
        eyebrowLeftY: 0.02,
        eyebrowRightY: 0.02,
        eyeOpenLeft: Math.max(0.28, 0.72 - blink * 0.5),
        eyeOpenRight: Math.max(0.28, 0.72 - blink * 0.5),
        mouthOpen: 0.42 + bounce * 0.14,
        mouthWidth: 1.18,
        mouthSmile: 1,
        cheekBlush: 0.78,
      };
    }

    case 'SURPRISED': {
      const shake = Math.sin(timeSec * 18) * 0.014;
      return {
        ...base,
        headRotX: -0.1 + shake,
        headRotY: px * 0.2,
        headRotZ: shake * 1.2,
        torsoRotX: -0.08,
        torsoPosY: 0.035,
        torsoPosZ: -0.06,
        leftShoulderRotX: -1.12,
        leftShoulderRotZ: 0.58,
        leftElbowRotX: -1.42,
        rightShoulderRotX: -1.12,
        rightShoulderRotZ: -0.58,
        rightElbowRotX: -1.42,
        eyebrowLeftY: 0.04,
        eyebrowRightY: 0.04,
        eyebrowLeftRotZ: 0.14,
        eyebrowRightRotZ: -0.14,
        eyeOpenLeft: 1.22,
        eyeOpenRight: 1.22,
        pupilScale: 0.78,
        mouthOpen: 0.85,
        mouthWidth: 0.62,
        mouthSmile: -0.1,
        cheekBlush: 0.58,
      };
    }

    case 'SAD': {
      return {
        ...base,
        headRotX: 0.22 + Math.sin(timeSec * 1.1) * 0.02,
        headRotY: Math.sin(timeSec * 0.8) * 0.06 + px * 0.12,
        headRotZ: 0.08,
        torsoRotX: 0.1,
        torsoPosY: -0.02 + breathe * 0.008,
        leftShoulderRotX: -0.34,
        leftShoulderRotZ: 0.08,
        leftElbowRotX: -0.78,
        rightShoulderRotX: -0.34,
        rightShoulderRotZ: -0.08,
        rightElbowRotX: -0.78,
        eyebrowLeftY: -0.014,
        eyebrowRightY: -0.014,
        eyebrowLeftRotZ: 0.28,
        eyebrowRightRotZ: -0.28,
        eyeOpenLeft: 0.64 - blink * 0.4,
        eyeOpenRight: 0.64 - blink * 0.4,
        pupilScale: 1.05,
        mouthOpen: 0.06,
        mouthWidth: 0.78,
        mouthSmile: -0.82,
        cheekBlush: 0.18,
      };
    }
  }
}

const TOUCH_REACTIONS: Record<TouchZone, TouchReactionResult[]> = {
  head: [
    {
      state: 'HAPPY',
      durationMs: 2400,
      message: 'Hehe! Watch the curls, buddy — just styled them!',
      caption: 'Head pat reaction',
    },
    {
      state: 'SURPRISED',
      durationMs: 2000,
      message: 'Boing! Careful, my brain is analyzing forest secrets!',
      caption: 'Playful hair tap',
    },
  ],
  nose: [
    {
      state: 'SURPRISED',
      durationMs: 2200,
      message: 'Boop! Hey, that tickles! Achoo—just kidding!',
      caption: 'Nose boop reaction',
    },
    {
      state: 'HAPPY',
      durationMs: 2200,
      message: 'Beep-boop! You found my giggle button!',
      caption: 'Funny nose tap',
    },
  ],
  glasses: [
    {
      state: 'THINKING',
      durationMs: 2600,
      message: 'Adjusting my focus glasses... analyzing 100% clearer now!',
      caption: 'Glasses tap • Analyzing',
    },
  ],
  face: [
    {
      state: 'HAPPY',
      durationMs: 2300,
      message: 'Ayy, gentle cheeks! Ready to chat whenever you are!',
      caption: 'Playful cheek reaction',
    },
    {
      state: 'SAD',
      durationMs: 2100,
      message: 'Whoa, easy there buddy — gentle pats please!',
      caption: 'Gentle pout reaction',
    },
  ],
  badge: [
    {
      state: 'SPEAKING',
      durationMs: 2700,
      message: 'Yep, official THIYAGIS badge! Certified AI buddy!',
      caption: 'ID badge inspection',
    },
  ],
  body: [
    {
      state: 'HAPPY',
      durationMs: 2200,
      message: 'Hey! Maroon shirt check — looking sharp for our chat!',
      caption: 'Friendly poke reaction',
    },
  ],
};

const touchCounters: Partial<Record<TouchZone, number>> = {};

export function getTouchReaction(zone: TouchZone): TouchReactionResult {
  const options = TOUCH_REACTIONS[zone];
  const count = touchCounters[zone] ?? 0;
  touchCounters[zone] = count + 1;
  return options[count % options.length];
}

/**
 * Local Stage-1 input analyzer that triggers expressive character reactions
 * when a user types a sample phrase or question — WITHOUT fabricating an AI answer.
 */
export function analyzeInputForReaction(rawText: string): LocalReactionAnalysis {
  const text = rawText.trim().toLowerCase();

  if (/\b(sad|sorry|cry|tired|bad|upset|miss)\b/.test(text)) {
    return {
      reactionState: 'SAD',
      analyzeDurationMs: 1300,
      reactDurationMs: 3200,
      moodLabel: 'Empathy pose',
      bubbleText:
        'I noticed a gentler tone! Showing my empathy animation now. (Stage 1 preview — real AI replies connect in Stage 4.)',
      caption: 'Stage 1 • Local animation preview (no LLM connected)',
    };
  }

  if (/\b(wow|omg|whoa|surprise|amazing|really|no way)\b/.test(text) || text.endsWith('!')) {
    return {
      reactionState: 'SURPRISED',
      analyzeDurationMs: 1100,
      reactDurationMs: 2600,
      moodLabel: 'Excited reaction',
      bubbleText:
        'Whoa, energetic message! Playing my surprised reaction. (Stage 1 preview — Repeat arrives in Stage 3 & AI in Stage 4.)',
      caption: 'Stage 1 • Local animation preview (no LLM connected)',
    };
  }

  if (/\b(hi|hello|hey|vanakkam|namaste|happy|good|cool|nice|love|thanks)\b/.test(text)) {
    return {
      reactionState: 'HAPPY',
      analyzeDurationMs: 1000,
      reactDurationMs: 2800,
      moodLabel: 'Friendly greeting',
      bubbleText:
        'Happy vibes detected! Smiling wide for you. (Stage 1 preview — live voice & AI chat unlock in Stages 2–4.)',
      caption: 'Stage 1 • Local animation preview (no LLM connected)',
    };
  }

  if (text.includes('?') || /\b(what|why|how|when|where|who|explain)\b/.test(text)) {
    return {
      reactionState: 'SPEAKING',
      analyzeDurationMs: 1900,
      reactDurationMs: 2800,
      moodLabel: 'Question analyzed',
      bubbleText:
        'Great question! I switched into Analyzing → Speaking pose to preview how I react. Real AI answers connect via the secure backend in Stage 4.',
      caption: 'Stage 1 • Local animation preview (no LLM connected)',
    };
  }

  return {
    reactionState: 'SPEAKING',
    analyzeDurationMs: 1500,
    reactDurationMs: 2600,
    moodLabel: 'Message analyzed',
    bubbleText:
      'Got your message and ran my Listening → Analyzing → Speaking animation! Full Repeat & AI engines plug in during Stages 3–4.',
    caption: 'Stage 1 • Local animation preview (no LLM connected)',
  };
}
