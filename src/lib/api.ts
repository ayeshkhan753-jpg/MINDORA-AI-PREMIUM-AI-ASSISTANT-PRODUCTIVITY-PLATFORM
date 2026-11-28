let inMemoryAuthToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryAuthToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (inMemoryAuthToken) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json()
    : await res.text();

  if (!res.ok) {
    const message =
      typeof data === 'object' && data !== null && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed with status ${res.status}`;
    const code =
      typeof data === 'object' && data !== null && 'code' in data
        ? String((data as { code: unknown }).code)
        : undefined;
    throw new ApiError(message, res.status, code);
  }

  return data as T;
}

export async function downloadAuthorizedFile(path: string, filename: string): Promise<void> {
  const headers = new Headers();
  if (inMemoryAuthToken) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }
  const res = await fetch(path, { headers });
  if (!res.ok) {
    const text = await res.text();
    throw new ApiError(text || 'Failed to download file.', res.status);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function streamChatMessage(
  conversationId: string,
  payload: {
    message: string;
    model?: string;
    responseLength?: 'concise' | 'balanced' | 'detailed';
    creativity?: 'low' | 'medium' | 'high';
  },
  callbacks: {
    onChunk: (delta: string) => void;
    onDone: (data: {
      userMessageId: string;
      assistantMessageId: string;
      title: string;
      content: string;
      model: string;
    }) => void;
    onError: (message: string) => void;
  }
): Promise<void> {
  const headers = new Headers({
    'Content-Type': 'application/json',
  });
  if (inMemoryAuthToken) {
    headers.set('Authorization', `Bearer ${inMemoryAuthToken}`);
  }

  const res = await fetch(`/api/chat/conversations/${conversationId}/send`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new ApiError(errBody.error || 'Failed to stream response.', res.status, errBody.code);
  }

  if (!res.body) {
    throw new ApiError('Streaming response body unavailable.', 500);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const lines = frame.split('\n');
      let eventType = 'message';
      let dataRaw = '';
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataRaw += line.slice(5).trim();
        }
      }
      if (!dataRaw) continue;
      try {
        const parsed = JSON.parse(dataRaw);
        if (eventType === 'chunk' && typeof parsed.delta === 'string') {
          callbacks.onChunk(parsed.delta);
        } else if (eventType === 'done') {
          callbacks.onDone(parsed);
        } else if (eventType === 'error') {
          callbacks.onError(parsed.error || 'AI generation failed.');
        }
      } catch {
        // Ignore malformed SSE frame fragment
      }
    }
  }
}
