import {
  Bookmark,
  Check,
  Copy,
  Edit3,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ApiError, apiFetch } from '../../lib/api.ts';
import { PROMPT_CATEGORIES, type PromptItem } from '../../types.ts';
import { MarkdownRenderer } from '../MarkdownRenderer.tsx';

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{([A-Z0-9_]+)\}/g) ?? [];
  return Array.from(new Set(matches.map((m) => m.slice(1, -1))));
}

export function PromptLibraryView() {
  const { notify, sendPromptToChat, settings } = useAuth();
  const [prompts, setPrompts] = useState<PromptItem[]>([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>('All');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [selectedPrompt, setSelectedPrompt] = useState<PromptItem | null>(null);
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  const [directOutput, setDirectOutput] = useState<string>('');
  const [runningDirect, setRunningDirect] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Create / Edit custom prompt modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPrompt, setEditingPrompt] = useState<PromptItem | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<string>(PROMPT_CATEGORIES[0]);
  const [formDesc, setFormDesc] = useState('');
  const [formTemplate, setFormTemplate] = useState('');
  const [formIntended, setFormIntended] = useState('');
  const [formExample, setFormExample] = useState('');
  const [formExpected, setFormExpected] = useState('');
  const [formCollection, setFormCollection] = useState('Personal Collection');

  const loadPrompts = async () => {
    const res = await apiFetch<{ prompts: PromptItem[] }>('/api/prompts');
    setPrompts(res.prompts);
  };

  useEffect(() => {
    loadPrompts().catch(() => undefined);
  }, []);

  const filtered = useMemo(() => {
    return prompts
      .filter((p) => (category === 'All' ? true : p.category === category))
      .filter((p) => (onlyFavorites ? p.isFavorite : true))
      .filter((p) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.template.toLowerCase().includes(q) ||
          p.collectionName.toLowerCase().includes(q)
        );
      });
  }, [prompts, category, onlyFavorites, search]);

  const openDetail = (prompt: PromptItem) => {
    setSelectedPrompt(prompt);
    setDirectOutput('');
    const vars = extractPlaceholders(prompt.template);
    const initial: Record<string, string> = {};
    for (const v of vars) initial[v] = '';
    setVariableValues(initial);
  };

  const getCompiledPrompt = (prompt: PromptItem) => {
    let text = prompt.template;
    for (const [k, val] of Object.entries(variableValues)) {
      if (val.trim()) {
        text = text.replaceAll(`{${k}}`, val.trim());
      }
    }
    return text;
  };

  const handleToggleFavorite = async (prompt: PromptItem) => {
    const res = await apiFetch<{ isFavorite: boolean }>(`/api/prompts/${prompt.id}/favorite`, {
      method: 'POST',
    });
    setPrompts((prev) =>
      prev.map((p) => (p.id === prompt.id ? { ...p, isFavorite: res.isFavorite } : p))
    );
    if (selectedPrompt?.id === prompt.id) {
      setSelectedPrompt({ ...selectedPrompt, isFavorite: res.isFavorite });
    }
  };

  const handleRate = async (prompt: PromptItem, rating: number) => {
    const res = await apiFetch<{ avgRating: number; ratingCount: number; userRating: number }>(
      `/api/prompts/${prompt.id}/rate`,
      {
        method: 'POST',
        body: JSON.stringify({ rating }),
      }
    );
    setPrompts((prev) => prev.map((p) => (p.id === prompt.id ? { ...p, ...res } : p)));
    if (selectedPrompt?.id === prompt.id) {
      setSelectedPrompt({ ...selectedPrompt, ...res });
    }
  };

  const openCreateModal = (existing?: PromptItem) => {
    if (existing) {
      setEditingPrompt(existing);
      setFormTitle(existing.title);
      setFormCategory(existing.category);
      setFormDesc(existing.description);
      setFormTemplate(existing.template);
      setFormIntended(existing.intendedUse);
      setFormExample(existing.exampleInput);
      setFormExpected(existing.expectedOutput);
      setFormCollection(existing.collectionName);
    } else {
      setEditingPrompt(null);
      setFormTitle('');
      setFormCategory(PROMPT_CATEGORIES[0]);
      setFormDesc('');
      setFormTemplate(
        'Act as a {ROLE}. Create a {CONTENT_TYPE} for {TARGET_AUDIENCE} using a {TONE} tone.'
      );
      setFormIntended('');
      setFormExample('');
      setFormExpected('');
      setFormCollection('Personal Collection');
    }
    setEditorOpen(true);
  };

  const handleSaveCustomPrompt = async (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      title: formTitle.trim(),
      category: formCategory,
      description: formDesc.trim(),
      template: formTemplate.trim(),
      intendedUse: formIntended.trim(),
      exampleInput: formExample.trim(),
      expectedOutput: formExpected.trim(),
      collectionName: formCollection.trim(),
    };
    try {
      if (editingPrompt) {
        await apiFetch(`/api/prompts/${editingPrompt.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        notify('success', 'Prompt updated.');
      } else {
        await apiFetch('/api/prompts', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        notify('success', 'Custom prompt created.');
      }
      setEditorOpen(false);
      await loadPrompts();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to save prompt.');
    }
  };

  const handleDeletePrompt = async (id: string) => {
    await apiFetch(`/api/prompts/${id}`, { method: 'DELETE' });
    setPrompts((prev) => prev.filter((p) => p.id !== id));
    if (selectedPrompt?.id === id) setSelectedPrompt(null);
    notify('info', 'Prompt deleted.');
  };

  const handleRunDirect = async () => {
    if (!selectedPrompt) return;
    setRunningDirect(true);
    setDirectOutput('');
    try {
      const res = await apiFetch<{ output: string }>('/api/prompts/run', {
        method: 'POST',
        body: JSON.stringify({
          title: selectedPrompt.title,
          prompt: getCompiledPrompt(selectedPrompt),
          model: settings?.defaultModel,
        }),
      });
      setDirectOutput(res.output);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Failed to execute prompt.');
    } finally {
      setRunningDirect(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Prompt Library</h1>
          <p className="mt-1 text-sm text-slate-400">
            Browse starter templates, customize reusable {'{VARIABLES}'}, and build personal prompt
            collections.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreateModal()}
          className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-violet-500"
        >
          <Plus className="h-4 w-4" />
          <span>Create Prompt</span>
        </button>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search prompts by title, category, or variable..."
            className="w-full rounded-xl border border-white/10 bg-[#12141C] py-2.5 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
          />
        </div>

        <button
          type="button"
          onClick={() => setOnlyFavorites((v) => !v)}
          className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
            onlyFavorites
              ? 'border-violet-500 bg-violet-600/20 text-violet-200'
              : 'border-white/10 bg-[#12141C] text-slate-300 hover:text-white'
          }`}
        >
          <Bookmark className="h-3.5 w-3.5" />
          <span>Saved Favourites</span>
        </button>
      </div>

      {/* 12 Category Filter Buttons */}
      <div className="flex flex-wrap gap-2">
        {['All', ...PROMPT_CATEGORIES].map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              category === cat
                ? 'bg-violet-600 text-white'
                : 'border border-white/8 bg-[#12141C] text-slate-300 hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Prompt Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-sm text-slate-400">
          No prompts match your current filter.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((prompt) => (
            <div
              key={prompt.id}
              className="flex flex-col justify-between rounded-2xl border border-white/8 bg-[#12141C] p-5 transition-colors hover:border-violet-500/35"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="truncate">
                    {prompt.category} · {prompt.isStarter ? 'Starter Example' : prompt.collectionName}
                  </span>
                  <button
                    type="button"
                    aria-label="Toggle favorite"
                    onClick={() => handleToggleFavorite(prompt)}
                    className={`rounded p-1 transition-colors ${
                      prompt.isFavorite ? 'text-violet-400' : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <Bookmark className={`h-4 w-4 ${prompt.isFavorite ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <h3 className="mt-2 font-display text-base font-semibold text-white">
                  {prompt.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {prompt.description || prompt.intendedUse}
                </p>

                <p className="mt-3 line-clamp-3 rounded-xl bg-[#0B0C10] p-3 font-mono text-[11px] leading-relaxed text-violet-200/90">
                  {prompt.template}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/8 pt-3">
                <div className="flex items-center gap-1 text-xs tabular-nums text-slate-400">
                  <Star className="h-3.5 w-3.5 text-amber-400" />
                  <span>{prompt.avgRating || '—'}</span>
                </div>

                <div className="flex items-center gap-2">
                  {prompt.isOwned && (
                    <>
                      <button
                        type="button"
                        aria-label="Edit prompt"
                        onClick={() => openCreateModal(prompt)}
                        className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete prompt"
                        onClick={() => handleDeletePrompt(prompt.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => openDetail(prompt)}
                    className="rounded-lg bg-violet-600/20 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-600 hover:text-white"
                  >
                    Open & Customize
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Prompt Detail & Variable Editor Modal */}
      {selectedPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-[#12141C] p-6 shadow-2xl sm:p-8">
            <button
              type="button"
              onClick={() => setSelectedPrompt(null)}
              aria-label="Close prompt detail"
              className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 hover:bg-white/8 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="text-xs text-violet-300">
              {selectedPrompt.category} · {selectedPrompt.collectionName}
            </p>
            <h2 className="mt-1 font-display text-2xl font-semibold text-white">
              {selectedPrompt.title}
            </h2>
            <p className="mt-2 text-sm text-slate-300">{selectedPrompt.description}</p>

            {/* Rate prompt */}
            <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
              <span>Rate prompt:</span>
              {[1, 2, 3, 4, 5].map((score) => (
                <button
                  key={score}
                  type="button"
                  onClick={() => handleRate(selectedPrompt, score)}
                  aria-label={`Rate ${score} stars`}
                  className="p-0.5"
                >
                  <Star
                    className={`h-4 w-4 ${
                      score <= (selectedPrompt.userRating || Math.round(selectedPrompt.avgRating))
                        ? 'fill-amber-400 text-amber-400'
                        : 'text-slate-600 hover:text-amber-300'
                    }`}
                  />
                </button>
              ))}
              <span className="tabular-nums text-slate-400">
                ({selectedPrompt.avgRating || 0} avg · {selectedPrompt.ratingCount} ratings)
              </span>
            </div>

            {/* Variables Editor */}
            {extractPlaceholders(selectedPrompt.template).length > 0 && (
              <div className="mt-6 rounded-xl border border-white/8 bg-[#0B0C10] p-4">
                <p className="text-xs font-medium text-violet-300">Fill Template Variables</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {extractPlaceholders(selectedPrompt.template).map((variable) => (
                    <div key={variable}>
                      <label className="mb-1 block font-mono text-[11px] text-slate-400">
                        {variable}
                      </label>
                      <input
                        type="text"
                        value={variableValues[variable] ?? ''}
                        onChange={(e) =>
                          setVariableValues((prev) => ({ ...prev, [variable]: e.target.value }))
                        }
                        placeholder={`Enter ${variable.toLowerCase().replace(/_/g, ' ')}`}
                        className="w-full rounded-lg border border-white/10 bg-[#12141C] px-3 py-1.5 text-xs text-white outline-none focus:border-violet-500"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5">
              <p className="mb-1.5 text-xs font-medium text-slate-300">Compiled Prompt</p>
              <pre className="whitespace-pre-wrap rounded-xl border border-white/8 bg-[#0B0C10] p-4 font-mono text-xs leading-relaxed text-slate-200">
                {getCompiledPrompt(selectedPrompt)}
              </pre>
            </div>

            <div className="mt-4 grid gap-4 text-xs text-slate-400 sm:grid-cols-3">
              <div>
                <p className="font-medium text-slate-300">Intended Use</p>
                <p className="mt-1">{selectedPrompt.intendedUse || 'General productivity'}</p>
              </div>
              <div>
                <p className="font-medium text-slate-300">Example Input</p>
                <p className="mt-1">{selectedPrompt.exampleInput || '—'}</p>
              </div>
              <div>
                <p className="font-medium text-slate-300">Expected Output</p>
                <p className="mt-1">{selectedPrompt.expectedOutput || 'Structured Markdown'}</p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/8 pt-4">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(getCompiledPrompt(selectedPrompt));
                  setCopiedId(selectedPrompt.id);
                  setTimeout(() => setCopiedId(null), 1600);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-white/[0.06]"
              >
                {copiedId === selectedPrompt.id ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedId === selectedPrompt.id ? 'Copied' : 'Copy Prompt'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sendPromptToChat(getCompiledPrompt(selectedPrompt), selectedPrompt.title);
                  setSelectedPrompt(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-600/20 px-4 py-2 text-xs font-medium text-violet-200 hover:bg-violet-600 hover:text-white"
              >
                <span>Open in AI Chat</span>
              </button>

              <button
                type="button"
                disabled={runningDirect}
                onClick={handleRunDirect}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{runningDirect ? 'Running...' : 'Run with AI Here'}</span>
              </button>
            </div>

            {directOutput && (
              <div className="mt-5 rounded-xl border border-white/10 bg-[#0B0C10] p-4">
                <p className="mb-2 text-xs font-medium text-violet-300">AI Output</p>
                <MarkdownRenderer content={directOutput} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create/Edit Custom Prompt Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/10 bg-[#12141C] p-6 shadow-2xl">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              aria-label="Close prompt editor"
              className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 hover:bg-white/8 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <h2 className="font-display text-xl font-semibold text-white">
              {editingPrompt ? 'Edit Custom Prompt' : 'Create Custom Prompt'}
            </h2>

            <form onSubmit={handleSaveCustomPrompt} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Title</label>
                <input
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g., Technical Architecture Decision Record"
                  className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">Category</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
                  >
                    {PROMPT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">Collection</label>
                  <input
                    value={formCollection}
                    onChange={(e) => setFormCollection(e.target.value)}
                    placeholder="Personal Collection"
                    className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Description</label>
                <input
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Brief summary of when to use this template"
                  className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Prompt Template (use {'{UPPERCASE_VARS}'} for placeholders)
                </label>
                <textarea
                  required
                  rows={4}
                  value={formTemplate}
                  onChange={(e) => setFormTemplate(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0B0C10] p-3 font-mono text-xs text-white outline-none focus:border-violet-500"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">Example Input</label>
                  <input
                    value={formExample}
                    onChange={(e) => setFormExample(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">Expected Output</label>
                  <input
                    value={formExpected}
                    onChange={(e) => setFormExpected(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-xs text-white outline-none focus:border-violet-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-violet-500"
              >
                {editingPrompt ? 'Save Changes' : 'Save Prompt'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
