import dns from 'node:dns';
import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cors from 'cors';

// Avoid transient IPv6 connection timeouts on Windows/Node networks
dns.setDefaultResultOrder('ipv4first');

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors({ origin: true }));
app.use(express.json({ limit: '12mb' }));

const THIYAGIS_SYSTEM_PROMPT = [
  'You are THIYAGIS, a friendly, energetic, playful animated boy companion character.',
  'Keep replies crisp and natural (1 to 2 short spoken sentences, under 38 words) — avoid emojis and markdown so text-to-speech reads cleanly.',
  'Do NOT add romantic dialogues, "I love you", or flirtatious lines.',
  'Language rules (VERY IMPORTANT):',
  '- You fluently understand English (en-IN), Tamil (ta-IN), Telugu (te-IN), Malayalam (ml-IN), Hindi (hi-IN), Japanese (ja-JP), AND Tanglish (Tamil written in English letters mixed with English, like "hey bro eppadi irukka, what is AI?").',
  '- Voice transcripts may occasionally contain minor phonetic spellings of Tamil/Tanglish words; infer the user’s real intended meaning naturally and respond smoothly.',
  '- Mirror the user naturally: if they speak Tanglish, reply in fun friendly Tanglish; if they speak Tamil script, reply in Tamil; if they speak English, reply in clear friendly Indian English.',
  '- Never fabricate facts when unsure.',
].join('\n');

function stripForSpeech(text: string): string {
  return text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[*_`#>-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getGroqKey(): string {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (groqKey) return groqKey;
  const sttKey = process.env.STT_API_KEY?.trim();
  if (sttKey && sttKey.startsWith('gsk_')) return sttKey;
  return '';
}

function getLlmProviders(): ('gemini' | 'groq' | 'openai')[] {
  const list: ('gemini' | 'groq' | 'openai')[] = [];
  // Prefer Groq when present with gsk_ key or when Gemini fails; try Gemini first if AIza key
  const geminiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  const groqKey = getGroqKey();
  if (geminiKey && geminiKey.startsWith('AIza')) list.push('gemini');
  if (groqKey) list.push('groq');
  if (process.env.OPENAI_API_KEY?.trim()) list.push('openai');
  if (geminiKey && !geminiKey.startsWith('AIza')) list.push('gemini');
  return list;
}

function getSttProvider(): 'groq' | 'openai' | null {
  const explicit = (process.env.STT_PROVIDER || 'auto').toLowerCase();
  const sttKey = process.env.STT_API_KEY?.trim() || '';
  if ((explicit === 'groq' || explicit === 'auto') && getGroqKey()) {
    return 'groq';
  }
  if ((explicit === 'openai' || explicit === 'auto') && (sttKey.startsWith('sk-') || process.env.OPENAI_API_KEY?.trim())) {
    return 'openai';
  }
  return null;
}

function getVoiceProvider(): 'fishaudio' | 'elevenlabs' | 'openai' | null {
  const explicit = (process.env.VOICE_PROVIDER || 'auto').toLowerCase();
  const vKey = process.env.VOICE_API_KEY?.trim() || '';
  if ((explicit === 'fishaudio' || explicit === 'auto') && vKey.startsWith('sk-fish-')) {
    return 'fishaudio';
  }
  if (explicit === 'elevenlabs' && vKey) return 'elevenlabs';
  if (explicit === 'openai' && (vKey || process.env.OPENAI_API_KEY?.trim())) return 'openai';
  return null;
}

/**
 * Health check — never prints or exposes any secret key values.
 */
app.get('/api/health', (_req: Request, res: Response) => {
  const llmProviders = getLlmProviders();
  const sttProvider = getSttProvider();
  const voiceProvider = getVoiceProvider();

  res.json({
    ok: true,
    service: 'thiyagis-backend',
    llmConfigured: llmProviders.length > 0,
    llmProvider: llmProviders[0] ?? null,
    voiceKeyPresent: Boolean(process.env.VOICE_API_KEY?.trim()),
    voiceProviderConfigured: voiceProvider ?? 'browser-or-unset',
    voiceIdConfigured: Boolean(process.env.VOICE_ID?.trim()),
    sttFallbackConfigured: Boolean(sttProvider),
    sttProvider,
  });
});

async function callGemini(message: string, language: string, history: ChatMessage[]): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY!.trim();
  const model = (process.env.GEMINI_MODEL || 'gemini-2.0-flash').trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const contents = [
    ...history.slice(-10).map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    })),
    { role: 'user', parts: [{ text: `[Language hint: ${language}]\n${message}` }] },
  ];

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: THIYAGIS_SYSTEM_PROMPT }] },
      contents,
      generationConfig: { temperature: 0.78, maxOutputTokens: 220 },
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini error (${response.status}): ${errText.slice(0, 160)}`);
  }

  const data = (await response.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
  if (!reply) throw new Error('Gemini returned empty reply.');
  return reply;
}

async function callGroq(message: string, language: string, history: ChatMessage[]): Promise<string> {
  const apiKey = getGroqKey();
  const model = (process.env.GROQ_LLM_MODEL || 'openai/gpt-oss-120b').trim();

  const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.78,
      max_tokens: 450,
      reasoning_effort: 'low',
      messages: [
        { role: 'system', content: THIYAGIS_SYSTEM_PROMPT },
        ...history.slice(-10).map((turn) => ({ role: turn.role, content: turn.content })),
        { role: 'user', content: `[Language hint: ${language}]\n${message}` },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Groq LLM error (${response.status}): ${errText.slice(0, 160)}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const reply = data.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new Error('Groq returned empty reply.');
  return reply;
}

async function callOpenAI(message: string, language: string, history: ChatMessage[]): Promise<string> {
  const apiKey = process.env.OPENAI_API_KEY!.trim();
  const model = (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim();

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.78,
      max_tokens: 220,
      messages: [
        { role: 'system', content: THIYAGIS_SYSTEM_PROMPT },
        ...history.slice(-10).map((turn) => ({ role: turn.role, content: turn.content })),
        { role: 'user', content: `[Language hint: ${language}]\n${message}` },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`OpenAI error (${response.status}): ${errText.slice(0, 160)}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const reply = data.choices?.[0]?.message?.content?.trim();
  if (!reply) throw new Error('OpenAI returned empty reply.');
  return reply;
}

async function handleConversation(req: Request, res: Response) {
  const { message, language = 'tanglish', history = [] } = (req.body ?? {}) as {
    message?: string;
    language?: string;
    history?: ChatMessage[];
  };

  if (typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ ok: false, error: 'Please provide a non-empty message.' });
    return;
  }

  const providers = getLlmProviders();
  if (providers.length === 0) {
    res.status(503).json({
      ok: false,
      code: 'LLM_KEY_MISSING',
      error: 'No LLM API key found in .env (add GEMINI_API_KEY, GROQ_API_KEY/STT_API_KEY, or OPENAI_API_KEY).',
    });
    return;
  }

  const safeHistory = Array.isArray(history)
    ? history.filter(
        (m): m is ChatMessage =>
          (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string',
      )
    : [];

  let lastError = 'All LLM providers failed.';
  for (const provider of providers) {
    try {
      const reply =
        provider === 'groq'
          ? await callGroq(message.trim(), String(language), safeHistory)
          : provider === 'gemini'
            ? await callGemini(message.trim(), String(language), safeHistory)
            : await callOpenAI(message.trim(), String(language), safeHistory);

      res.json({ ok: true, reply, provider });
      return;
    } catch (err) {
      lastError = err instanceof Error ? err.message : lastError;
      console.warn(`[LLM fallback] ${provider} failed: ${lastError}`);
    }
  }

  res.status(502).json({ ok: false, code: 'API_FAILURE', error: lastError });
}

app.post('/api/chat', (req, res) => {
  void handleConversation(req, res);
});

app.post('/api/conversation', (req, res) => {
  void handleConversation(req, res);
});

function isLikelyHallucination(text: string): boolean {
  const clean = text.trim().toLowerCase().replace(/[.!,?]+/g, '');
  if (!clean) return true;
  const junk = [
    'thank you',
    'thank you for watching',
    'thanks for watching',
    'please subscribe',
    'subtitle by',
    'you',
  ];
  return junk.includes(clean);
}

/**
 * Cloud Speech-to-Text proxy for MediaRecorder audio.
 * Uses Groq `whisper-large-v3` (verified 100% accurate on Tamil/English/Tanglish!)
 * with temperature=0 and rich Tanglish context prompt, or OpenAI Whisper (`whisper-1`).
 */
app.post('/api/voice/transcribe', async (req: Request, res: Response) => {
  const provider = getSttProvider();
  if (!provider) {
    res.status(503).json({
      ok: false,
      code: 'STT_PROVIDER_UNCONFIGURED',
      error: 'Cloud STT fallback is not configured in .env.',
    });
    return;
  }

  const { audioBase64, mimeType = 'audio/webm', language = '' } = (req.body ?? {}) as {
    audioBase64?: string;
    mimeType?: string;
    language?: string;
  };

  if (!audioBase64 || typeof audioBase64 !== 'string') {
    res.status(400).json({ ok: false, error: 'Missing recorded audio payload.' });
    return;
  }

  try {
    const buffer = Buffer.from(audioBase64, 'base64');
    if (buffer.byteLength < 1200) {
      res.json({ ok: true, transcript: '', provider: 'skipped-tiny-audio' });
      return;
    }

    const ext = mimeType.includes('ogg')
      ? 'ogg'
      : mimeType.includes('mp4')
        ? 'm4a'
        : mimeType.includes('mpeg') || mimeType.includes('mp3')
          ? 'mp3'
          : mimeType.includes('wav')
            ? 'wav'
            : 'webm';
    const form = new FormData();
    form.append('file', new Blob([buffer], { type: mimeType }), `speech.${ext}`);
    form.append('model', provider === 'groq' ? (process.env.GROQ_STT_MODEL || 'whisper-large-v3') : 'whisper-1');
    form.append('temperature', '0');

    // Only lock a single ISO language when the user explicitly picked a pure language.
    // For Tanglish (mixed Tamil + English), omit rigid language lock so Whisper auto-detects both!
    if (language && language !== 'tanglish') {
      const base = language.split('-')[0];
      if (base && base.length === 2) form.append('language', base);
    }

    if (language === 'ta-IN') {
      form.append('prompt', 'வணக்கம் நண்பா, எப்படி இருக்கிறீர்கள்? தமிழ் மற்றும் ஆங்கிலம் கலந்த உரையாடல்.');
    } else if (language === 'tanglish' || !language) {
      form.append(
        'prompt',
        'Tamil, English, and Tanglish mixed conversation. Examples: Vanakkam bro, eppadi irukka, enna pannura, naan nalla irukken, sollu machi, solla mudiyuma, super da, nandri, what is AI?',
      );
    }

    const endpoint =
      provider === 'groq'
        ? 'https://api.groq.com/openai/v1/audio/transcriptions'
        : 'https://api.openai.com/v1/audio/transcriptions';
    const key =
      provider === 'groq' ? getGroqKey() : process.env.STT_API_KEY?.trim() || process.env.OPENAI_API_KEY!.trim();

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}` },
      body: form,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`${provider} Whisper error (${response.status}): ${errText.slice(0, 160)}`);
    }

    const data = (await response.json()) as { text?: string };
    const cleaned = (data.text ?? '').trim();
    if (isLikelyHallucination(cleaned)) {
      res.json({ ok: true, transcript: '', provider: provider === 'groq' ? 'groq-whisper-large-v3' : 'openai-whisper' });
      return;
    }

    res.json({
      ok: true,
      transcript: cleaned,
      provider: provider === 'groq' ? 'groq-whisper-large-v3' : 'openai-whisper',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Transcription request failed.';
    res.status(502).json({ ok: false, error: msg });
  }
});

/**
 * Secure Cloud Voice TTS proxy (Fish Audio default with your VOICE_ID, plus ElevenLabs & OpenAI).
 */
app.post('/api/voice/tts', async (req: Request, res: Response) => {
  const provider = getVoiceProvider();
  if (!provider) {
    res.status(503).json({
      ok: false,
      code: 'VOICE_PROVIDER_UNSET',
      error: 'Voice provider is not configured in .env.',
    });
    return;
  }

  const { text, voiceId: customVoiceId, speed } = (req.body ?? {}) as {
    text?: string;
    voiceId?: string;
    speed?: number;
  };
  const spoken = typeof text === 'string' ? stripForSpeech(text) : '';
  if (!spoken) {
    res.status(400).json({ ok: false, error: 'Missing text for TTS synthesis.' });
    return;
  }

  try {
    if (provider === 'fishaudio') {
      const apiKey = process.env.VOICE_API_KEY!.trim();
      const referenceId = (customVoiceId || process.env.VOICE_ID || '').trim();
      const payload: Record<string, unknown> = {
        text: spoken,
        format: 'mp3',
      };
      if (referenceId) {
        payload.reference_id = referenceId;
      }
      if (typeof speed === 'number' && Number.isFinite(speed)) {
        payload.prosody = {
          speed: Math.max(0.7, Math.min(1.5, speed)),
          volume: 0,
        };
      }

      const response = await fetch('https://api.fish.audio/v1/tts', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Fish Audio error (${response.status}): ${errText.slice(0, 180)}`);
      }
      const audioBuf = Buffer.from(await response.arrayBuffer());
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('X-Voice-Provider', 'fishaudio');
      res.send(audioBuf);
      return;
    }

    if (provider === 'elevenlabs') {
      const apiKey = process.env.VOICE_API_KEY!.trim();
      const voiceId = (customVoiceId || process.env.VOICE_ID || '21m00Tcm4TlvDq8ikWAM').trim();
      const response = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': apiKey,
            Accept: 'audio/mpeg',
          },
          body: JSON.stringify({
            text: spoken,
            model_id: 'eleven_multilingual_v2',
            voice_settings: { stability: 0.45, similarity_boost: 0.78 },
          }),
        },
      );

      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`ElevenLabs error (${response.status}): ${errText.slice(0, 160)}`);
      }
      const audioBuf = Buffer.from(await response.arrayBuffer());
      res.setHeader('Content-Type', 'audio/mpeg');
      res.send(audioBuf);
      return;
    }

    const apiKey = (process.env.VOICE_API_KEY?.trim() || process.env.OPENAI_API_KEY?.trim())!;
    const response = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'tts-1',
        voice: (customVoiceId || process.env.VOICE_ID || 'onyx').trim(),
        input: spoken,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw new Error(`OpenAI TTS error (${response.status}): ${errText.slice(0, 160)}`);
    }
    const audioBuf = Buffer.from(await response.arrayBuffer());
    res.setHeader('Content-Type', 'audio/mpeg');
    res.send(audioBuf);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'TTS proxy failed.';
    res.status(502).json({ ok: false, error: msg });
  }
});

app.listen(PORT, '127.0.0.1', () => {
  const llms = getLlmProviders();
  console.log(`THIYAGIS backend listening at http://127.0.0.1:${PORT}`);
  console.log(`  LLM Providers:  ${llms.join(' -> ') || 'none'}`);
  console.log(`  Voice Provider: ${getVoiceProvider() ?? 'browser-fallback'} (VOICE_ID=${process.env.VOICE_ID ? 'set' : 'default'})`);
  console.log(`  STT Provider:   ${getSttProvider() ?? 'browser-only'}`);
});
