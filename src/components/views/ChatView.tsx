import {
  Check,
  Copy,
  Download,
  Edit3,
  Eraser,
  FilePlus2,
  Plus,
  RefreshCw,
  Send,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ApiError, apiFetch, streamChatMessage } from '../../lib/api.ts';
import type { ChatMessage, ConversationSummary, GeminiModelId } from '../../types.ts';
import { MarkdownRenderer } from '../MarkdownRenderer.tsx';

export function ChatView() {
  const { settings, notify, pendingPrompt, setPendingPrompt, saveContentToStudio } = useAuth();

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streamingText, setStreamingText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [model, setModel] = useState<GeminiModelId>(settings?.defaultModel ?? 'gemini-4-hydrogen');
  const [responseLength, setResponseLength] = useState<'concise' | 'balanced' | 'detailed'>(
    settings?.defaultLength ?? 'balanced'
  );
  const [creativity, setCreativity] = useState<'low' | 'medium' | 'high'>('medium');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = async (selectFirst = false) => {
    const res = await apiFetch<{ conversations: ConversationSummary[] }>('/api/chat/conversations');
    setConversations(res.conversations);
    if (selectFirst && res.conversations.length > 0 && !activeId) {
      setActiveId(res.conversations[0].id);
    }
  };

  useEffect(() => {
    loadConversations(true).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    apiFetch<{ conversation: ConversationSummary; messages: ChatMessage[] }>(
      `/api/chat/conversations/${activeId}`
    )
      .then((res) => {
        setMessages(res.messages);
        setModel(res.conversation.model);
        setResponseLength(res.conversation.responseLength);
        setCreativity(res.conversation.creativity);
      })
      .catch(() => undefined);
  }, [activeId]);

  useEffect(() => {
    if (pendingPrompt) {
      setInput(pendingPrompt.prompt);
      setPendingPrompt(null);
    }
  }, [pendingPrompt, setPendingPrompt]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streamingText]);

  const handleNewConversation = async (): Promise<string | null> => {
    try {
      const res = await apiFetch<{ conversation: ConversationSummary }>('/api/chat/conversations', {
        method: 'POST',
        body: JSON.stringify({ model, responseLength, creativity }),
      });
      setConversations((prev) => [res.conversation, ...prev]);
      setActiveId(res.conversation.id);
      setMessages([]);
      setErrorBanner(null);
      return res.conversation.id;
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to start conversation.');
      return null;
    }
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;

    setErrorBanner(null);
    let targetId = activeId;
    if (!targetId) {
      targetId = await handleNewConversation();
      if (!targetId) return;
    }

    const optimisticUser: ChatMessage = {
      id: `temp-user-${Date.now()}`,
      conversationId: targetId,
      role: 'user',
      content: trimmed,
      model,
      tokensEstimated: Math.ceil(trimmed.length / 4),
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticUser]);
    setInput('');
    setStreamingText('');
    setIsStreaming(true);

    try {
      await streamChatMessage(
        targetId,
        { message: trimmed, model, responseLength, creativity },
        {
          onChunk: (delta) => {
            setStreamingText((prev) => prev + delta);
          },
          onDone: (done) => {
            setStreamingText('');
            setIsStreaming(false);
            setMessages((prev) => [
              ...prev.filter((m) => m.id !== optimisticUser.id),
              { ...optimisticUser, id: done.userMessageId },
              {
                id: done.assistantMessageId,
                conversationId: targetId!,
                role: 'assistant',
                content: done.content,
                model: done.model,
                tokensEstimated: Math.ceil(done.content.length / 4),
                createdAt: new Date().toISOString(),
              },
            ]);
            setConversations((prev) =>
              prev.map((c) =>
                c.id === targetId
                  ? { ...c, title: done.title, updatedAt: new Date().toISOString() }
                  : c
              )
            );
          },
          onError: (msg) => {
            setStreamingText('');
            setIsStreaming(false);
            setErrorBanner(msg);
          },
        }
      );
    } catch (err) {
      setStreamingText('');
      setIsStreaming(false);
      const msg = err instanceof ApiError ? err.message : 'Failed to send message.';
      setErrorBanner(msg);
    }
  };

  const handleRegenerate = async () => {
    if (!activeId || isStreaming || messages.length === 0) return;
    setErrorBanner(null);
    setIsStreaming(true);
    try {
      const res = await apiFetch<{ message: ChatMessage }>(
        `/api/chat/conversations/${activeId}/regenerate`,
        { method: 'POST' }
      );
      setMessages((prev) => {
        const trimmed = prev[prev.length - 1]?.role === 'assistant' ? prev.slice(0, -1) : prev;
        return [...trimmed, res.message];
      });
    } catch (err) {
      setErrorBanner(err instanceof ApiError ? err.message : 'Unable to regenerate response.');
    } finally {
      setIsStreaming(false);
    }
  };

  const handleRenameSubmit = async (id: string) => {
    if (!renameValue.trim()) {
      setRenamingId(null);
      return;
    }
    const res = await apiFetch<{ conversation: ConversationSummary }>(
      `/api/chat/conversations/${id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ title: renameValue.trim() }),
      }
    );
    setConversations((prev) => prev.map((c) => (c.id === id ? res.conversation : c)));
    setRenamingId(null);
  };

  const handleClearMessages = async () => {
    if (!activeId) return;
    await apiFetch(`/api/chat/conversations/${activeId}/messages`, { method: 'DELETE' });
    setMessages([]);
    notify('info', 'Conversation messages cleared.');
  };

  const handleDeleteConversation = async (id: string) => {
    await apiFetch(`/api/chat/conversations/${id}`, { method: 'DELETE' });
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (activeId === id) {
        setActiveId(next[0]?.id ?? null);
      }
      return next;
    });
    notify('info', 'Conversation deleted.');
  };

  const handleExportConversation = () => {
    if (!activeConv || messages.length === 0) return;
    const text = messages
      .map((m) => `### ${m.role === 'user' ? 'You' : 'Mindora AI'}\n${m.content}`)
      .join('\n\n---\n\n');
    const blob = new Blob([`# ${activeConv.title}\n\n${text}`], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeConv.title.replace(/[^a-z0-9-_]+/gi, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const activeConv = conversations.find((c) => c.id === activeId);

  return (
    <div className="grid h-[calc(100vh-8.5rem)] min-h-[540px] gap-4 lg:grid-cols-12">
      {/* Left Conversation History Panel */}
      <aside className="flex flex-col overflow-hidden rounded-2xl border border-white/8 bg-[#12141C] lg:col-span-3">
        <div className="flex items-center justify-between border-b border-white/8 p-4">
          <h2 className="font-display text-sm font-semibold text-white">Conversations</h2>
          <button
            type="button"
            onClick={handleNewConversation}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {conversations.length === 0 ? (
            <p className="p-4 text-center text-xs text-slate-500">
              Start a conversation to build your history.
            </p>
          ) : (
            conversations.map((conv) => (
              <div
                key={conv.id}
                className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                  activeId === conv.id
                    ? 'bg-violet-600/20 text-white'
                    : 'text-slate-300 hover:bg-white/[0.04]'
                }`}
              >
                {renamingId === conv.id ? (
                  <input
                    autoFocus
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onBlur={() => handleRenameSubmit(conv.id)}
                    onKeyDown={(e) => e.key === 'Enter' && handleRenameSubmit(conv.id)}
                    className="w-full rounded bg-[#0B0C10] px-2 py-1 text-xs text-white outline-none ring-1 ring-violet-500"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveId(conv.id)}
                    className="min-w-0 flex-1 truncate text-left text-xs font-medium"
                  >
                    {conv.title}
                  </button>
                )}

                <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                  <button
                    type="button"
                    aria-label="Rename conversation"
                    onClick={() => {
                      setRenamingId(conv.id);
                      setRenameValue(conv.title);
                    }}
                    className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                  >
                    <Edit3 className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label="Delete conversation"
                    onClick={() => handleDeleteConversation(conv.id)}
                    className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Pane */}
      <section className="flex flex-col overflow-hidden rounded-2xl border border-white/8 bg-[#12141C] lg:col-span-9">
        {/* Chat Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-5 py-3.5">
          <div className="min-w-0">
            <h1 className="truncate font-display text-base font-semibold text-white">
              {activeConv?.title ?? 'AI Chat Assistant'}
            </h1>
            <p className="text-xs text-slate-400">
              {model} · {responseLength} · {creativity} reasoning
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select AI Model"
              value={model}
              onChange={(e) => setModel(e.target.value as GeminiModelId)}
              className="rounded-lg border border-white/10 bg-[#0B0C10] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-violet-500"
            >
              <option value="gemini-4-hydrogen">Gemini 4 Hydrogen</option>
              <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite</option>
            </select>

            <select
              aria-label="Response Length"
              value={responseLength}
              onChange={(e) =>
                setResponseLength(e.target.value as 'concise' | 'balanced' | 'detailed')
              }
              className="rounded-lg border border-white/10 bg-[#0B0C10] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-violet-500"
            >
              <option value="concise">Concise</option>
              <option value="balanced">Balanced</option>
              <option value="detailed">Detailed</option>
            </select>

            <select
              aria-label="Creativity and Reasoning Level"
              value={creativity}
              onChange={(e) => setCreativity(e.target.value as 'low' | 'medium' | 'high')}
              className="rounded-lg border border-white/10 bg-[#0B0C10] px-2.5 py-1.5 text-xs text-slate-200 outline-none focus:border-violet-500"
            >
              <option value="low">Focused</option>
              <option value="medium">Balanced</option>
              <option value="high">Creative</option>
            </select>

            <button
              type="button"
              onClick={handleExportConversation}
              disabled={messages.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/[0.06] disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export</span>
            </button>

            <button
              type="button"
              onClick={handleClearMessages}
              disabled={!activeId || messages.length === 0}
              className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/[0.06] disabled:opacity-40"
            >
              <Eraser className="h-3.5 w-3.5" />
              <span>Clear</span>
            </button>
          </div>
        </div>

        {/* Messages Area */}
        <div ref={scrollRef} className="flex-1 space-y-5 overflow-y-auto p-5">
          {messages.length === 0 && !streamingText ? (
            <div className="mx-auto flex h-full max-w-xl flex-col items-center justify-center text-center">
              <h2 className="font-display text-xl font-semibold text-white">
                How can Mindora help you think today?
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                Ask complex questions, debug code, brainstorm strategy, or refine drafts with full
                conversation context.
              </p>
              <div className="mt-6 grid w-full gap-2.5 sm:grid-cols-2">
                {[
                  'Explain Python async generators vs asyncio queues with a clean code example.',
                  'Outline a 90-day product launch plan for a developer analytics SaaS.',
                  'Summarize the trade-offs between REST pagination and cursor pagination.',
                  'Draft a polite, firm client email adjusting project milestone timelines.',
                ].map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => setInput(suggestion)}
                    className="rounded-xl border border-white/8 bg-[#0B0C10] p-3.5 text-left text-xs leading-relaxed text-slate-300 transition-colors hover:border-violet-500/40 hover:text-white"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-3xl rounded-2xl px-4 py-3.5 ${
                      msg.role === 'user'
                        ? 'bg-violet-600/20 border border-violet-500/30 text-slate-100'
                        : 'border border-white/8 bg-[#0B0C10] text-slate-100'
                    }`}
                  >
                    <p className="mb-1.5 text-[11px] font-medium text-slate-400">
                      {msg.role === 'user' ? 'You' : `Mindora AI · ${msg.model}`}
                    </p>
                    {msg.role === 'user' ? (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.content}</p>
                    ) : (
                      <MarkdownRenderer content={msg.content} />
                    )}
                  </div>

                  {msg.role === 'assistant' && (
                    <div className="mt-2 flex items-center gap-2 text-xs text-slate-400">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(msg.content);
                          setCopiedMsgId(msg.id);
                          setTimeout(() => setCopiedMsgId(null), 1500);
                        }}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-white/[0.06] hover:text-white"
                      >
                        {copiedMsgId === msg.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        <span>{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          saveContentToStudio({
                            title: activeConv?.title || 'Saved Chat Note',
                            contentType: 'Study Notes',
                            content: msg.content,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-white/[0.06] hover:text-white"
                      >
                        <FilePlus2 className="h-3.5 w-3.5" />
                        <span>Save to Studio</span>
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {isStreaming && (
                <div className="flex flex-col items-start">
                  <div className="max-w-3xl rounded-2xl border border-white/8 bg-[#0B0C10] px-4 py-3.5">
                    <p className="mb-1.5 text-[11px] font-medium text-violet-300">
                      Mindora AI · Generating response...
                    </p>
                    {streamingText ? (
                      <MarkdownRenderer content={streamingText} />
                    ) : (
                      <div className="flex items-center gap-1.5 py-2">
                        <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400" />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400 [animation-delay:120ms]" />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400 [animation-delay:240ms]" />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {errorBanner && (
          <div className="mx-5 mb-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
            {errorBanner}
          </div>
        )}

        {/* Composer */}
        <div className="border-t border-white/8 p-4">
          <div className="flex items-end gap-3 rounded-2xl border border-white/10 bg-[#0B0C10] p-2.5 focus-within:border-violet-500">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Ask Mindora AI anything... (Enter to send, Shift+Enter for new line)"
              className="max-h-40 flex-1 resize-none bg-transparent px-2 py-1 text-sm text-white placeholder-slate-500 outline-none"
            />
            <div className="flex items-center gap-1.5">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={handleRegenerate}
                  disabled={isStreaming}
                  title="Regenerate last response"
                  className="rounded-xl border border-white/10 p-2.5 text-slate-300 transition-colors hover:bg-white/[0.06] disabled:opacity-40"
                >
                  <RefreshCw className={`h-4 w-4 ${isStreaming ? 'animate-spin' : ''}`} />
                </button>
              )}
              <button
                type="button"
                onClick={handleSend}
                disabled={isStreaming || !input.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Send</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
