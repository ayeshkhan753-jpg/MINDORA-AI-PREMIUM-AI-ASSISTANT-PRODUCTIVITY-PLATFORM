import { GoogleGenAI, ThinkingLevel, type GenerateContentResponse } from '@google/genai';
import type { GeminiModelId } from './types.ts';

const ALLOWED_MODELS: ReadonlySet<string> = new Set([
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
]);

export function resolveModel(requested?: string): GeminiModelId {
  if (requested && ALLOWED_MODELS.has(requested)) {
    return requested as GeminiModelId;
  }
  return 'gemini-4-hydrogen';
}

export class GeminiServiceError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'GEMINI_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new GeminiServiceError(
      'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable live AI generation.',
      503,
      'API_KEY_MISSING'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function translateGeminiError(error: unknown): GeminiServiceError {
  if (error instanceof GeminiServiceError) return error;
  const rawMessage = error instanceof Error ? error.message : String(error);
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('401')) {
    return new GeminiServiceError(
      'Gemini API authentication failed. Verify your GEMINI_API_KEY in Settings > Secrets.',
      403,
      'API_KEY_INVALID'
    );
  }
  if (lower.includes('resource_exhausted') || lower.includes('429') || lower.includes('quota')) {
    return new GeminiServiceError(
      'Gemini API rate limit or quota exceeded. Please wait a moment and try again.',
      429,
      'RATE_LIMITED'
    );
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return new GeminiServiceError(
      'Requested Gemini model is unavailable. Switch to gemini-4-hydrogen in settings.',
      404,
      'MODEL_NOT_FOUND'
    );
  }
  return new GeminiServiceError(
    `AI service request failed: ${rawMessage.slice(0, 220)}`,
    502,
    'UPSTREAM_ERROR'
  );
}

function mapThinkingLevel(
  model: GeminiModelId,
  creativity: 'low' | 'medium' | 'high'
): ThinkingLevel | undefined {
  if (model !== 'gemini-4-hydrogen') return undefined;
  if (creativity === 'low') return ThinkingLevel.LOW;
  if (creativity === 'medium') return ThinkingLevel.MEDIUM;
  return ThinkingLevel.HIGH;
}

export interface GenerateTextOptions {
  prompt: string;
  systemInstruction?: string;
  model?: string;
  creativity?: 'low' | 'medium' | 'high';
}

export async function generateAIText(opts: GenerateTextOptions): Promise<{ text: string; model: GeminiModelId }> {
  const ai = getClient();
  const model = resolveModel(opts.model);
  const thinkingLevel = mapThinkingLevel(model, opts.creativity ?? 'medium');

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response: GenerateContentResponse = await ai.models.generateContent({
        model,
        contents: opts.prompt,
        config: {
          systemInstruction: opts.systemInstruction,
          ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
        },
      });
      const text = (response.text ?? '').trim();
      if (!text) {
        throw new GeminiServiceError('AI returned an empty response. Please refine your prompt and try again.', 502, 'EMPTY_RESPONSE');
      }
      return { text, model };
    } catch (err) {
      lastError = err;
      const translated = translateGeminiError(err);
      if (translated.status === 403 || translated.status === 503 || translated.status === 404) {
        throw translated;
      }
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw translateGeminiError(lastError);
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export async function streamAIChat(opts: {
  history: ChatTurn[];
  message: string;
  model?: string;
  responseLength: 'concise' | 'balanced' | 'detailed';
  creativity: 'low' | 'medium' | 'high';
  onChunk: (delta: string) => void;
}): Promise<{ fullText: string; model: GeminiModelId }> {
  const ai = getClient();
  const model = resolveModel(opts.model);
  const thinkingLevel = mapThinkingLevel(model, opts.creativity);

  const lengthGuidance =
    opts.responseLength === 'concise'
      ? 'Keep responses concise, direct, and scannable (under ~180 words unless code requires more).'
      : opts.responseLength === 'detailed'
        ? 'Provide thorough, well-structured, comprehensive explanations with clear sections and examples.'
        : 'Provide clear, well-paced responses with structured Markdown headings and clean code blocks when relevant.';

  const creativityGuidance =
    opts.creativity === 'low'
      ? 'Prioritize precision, determinism, and factual clarity.'
      : opts.creativity === 'high'
        ? 'Explore original angles, insightful analogies, and rich creative synthesis while staying accurate.'
        : 'Balance clarity with thoughtful, practical insight.';

  const systemInstruction = `You are Mindora AI, an intelligent assistant built for developers, writers, researchers, and creators. ${lengthGuidance} ${creativityGuidance} Format output cleanly in Markdown.`;

  const contents = [
    ...opts.history.slice(-16).map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.content }],
    })),
    {
      role: 'user',
      parts: [{ text: opts.message }],
    },
  ];

  try {
    const stream = await ai.models.generateContentStream({
      model,
      contents,
      config: {
        systemInstruction,
        ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
      },
    });

    let fullText = '';
    for await (const chunk of stream) {
      const c = chunk as GenerateContentResponse;
      const delta = c.text ?? '';
      if (delta) {
        fullText += delta;
        opts.onChunk(delta);
      }
    }

    if (!fullText.trim()) {
      throw new GeminiServiceError('No response text received from Gemini.', 502, 'EMPTY_RESPONSE');
    }

    return { fullText: fullText.trim(), model };
  } catch (err) {
    throw translateGeminiError(err);
  }
}

export function isGeminiConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
}
