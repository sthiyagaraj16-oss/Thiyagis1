import type {
  ServiceStatusError,
  SupportedLanguageCode,
} from '../types/companion';

export interface ConversationTurn {
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface BackendHealthStatus {
  online: boolean;
  llmConfigured: boolean;
  llmProvider: string | null;
  voiceKeyPresent: boolean;
  voiceProviderConfigured: string;
  sttFallbackConfigured: boolean;
}

export interface ConversationResult {
  ok: boolean;
  reply?: string;
  provider?: string;
  error?: ServiceStatusError;
}

/**
 * Connects cleanly to the secure Node/Express backend (/api/health, /api/chat, /api/conversation).
 * API keys stay strictly server-side inside .env. Never fabricates fake AI replies.
 */
export const conversationService = {
  async checkHealth(): Promise<BackendHealthStatus> {
    try {
      const response = await fetch('/api/health');
      if (!response.ok) throw new Error('Health check failed');
      const data = (await response.json()) as Partial<BackendHealthStatus>;
      return {
        online: true,
        llmConfigured: Boolean(data.llmConfigured),
        llmProvider: data.llmProvider ?? null,
        voiceKeyPresent: Boolean(data.voiceKeyPresent),
        voiceProviderConfigured: data.voiceProviderConfigured ?? 'browser-or-unset',
        sttFallbackConfigured: Boolean(data.sttFallbackConfigured),
      };
    } catch {
      return {
        online: false,
        llmConfigured: false,
        llmProvider: null,
        voiceKeyPresent: false,
        voiceProviderConfigured: 'offline',
        sttFallbackConfigured: false,
      };
    }
  },

  async sendMessage(
    message: string,
    language: SupportedLanguageCode,
    history: ConversationTurn[] = [],
  ): Promise<ConversationResult> {
    const cleaned = message.trim();
    if (!cleaned) {
      return {
        ok: false,
        error: {
          code: 'EMPTY_INPUT',
          message: 'Please speak or type a complete question first!',
          recoverable: true,
        },
      };
    }

    try {
      const response = await fetch('/api/conversation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: cleaned,
          language,
          history: history.slice(-10).map((t) => ({ role: t.role, content: t.content })),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        reply?: string;
        provider?: string;
        code?: string;
        error?: string;
      };

      if (!response.ok || !data.ok || !data.reply) {
        return {
          ok: false,
          error: {
            code: data.code === 'LLM_KEY_MISSING' ? 'LLM_KEY_MISSING' : 'API_FAILURE',
            message:
              data.error ??
              'Add GEMINI_API_KEY or OPENAI_API_KEY inside .env and start the backend (`npm run server`).',
            recoverable: true,
          },
        };
      }

      return { ok: true, reply: data.reply, provider: data.provider };
    } catch {
      return {
        ok: false,
        error: {
          code: 'NETWORK_ERROR',
          message:
            'Backend server is not running yet. Run `npm run server` (with your key inside .env) for AI Chat Mode — or switch to Repeat Mode for instant voice fun!',
          recoverable: true,
        },
      };
    }
  },
};
