import { Check, Copy, Download, FilePlus2, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ApiError, apiFetch } from '../../lib/api.ts';
import { WRITING_TONES, WRITING_TOOLS } from '../../types.ts';
import { MarkdownRenderer } from '../MarkdownRenderer.tsx';

export function WritingView() {
  const { settings, notify, saveContentToStudio } = useAuth();
  const [selectedTool, setSelectedTool] = useState<string>(WRITING_TOOLS[0]);
  const [topic, setTopic] = useState('');
  const [keywords, setKeywords] = useState('');
  const [audience, setAudience] = useState('');
  const [purpose, setPurpose] = useState('');
  const [tone, setTone] = useState<string>(settings?.defaultTone ?? 'Professional');
  const [language, setLanguage] = useState('English');
  const [length, setLength] = useState('Medium (500-800 words)');
  const [instructions, setInstructions] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [translateTarget, setTranslateTarget] = useState('Spanish');

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ content: string }>('/api/writing/generate', {
        method: 'POST',
        body: JSON.stringify({
          tool: selectedTool,
          topic: topic.trim(),
          keywords: keywords.trim(),
          audience: audience.trim(),
          purpose: purpose.trim(),
          tone,
          language,
          length,
          instructions: instructions.trim(),
          model: settings?.defaultModel,
        }),
      });
      setOutput(res.content);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to generate writing draft.');
    } finally {
      setLoading(false);
    }
  };

  const handleTransform = async (
    action: 'rewrite' | 'grammar' | 'shorten' | 'expand' | 'tone' | 'translate'
  ) => {
    if (!output.trim() || loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ content: string }>('/api/writing/transform', {
        method: 'POST',
        body: JSON.stringify({
          action,
          content: output,
          tone,
          language: translateTarget,
          model: settings?.defaultModel,
        }),
      });
      setOutput(res.content);
      notify('success', `Applied "${action}" refinement.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Refinement failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleExportTxt = () => {
    if (!output) return;
    const blob = new Blob([output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selectedTool.toLowerCase().replace(/\s+/g, '-')}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-white">AI Writing Assistant</h1>
        <p className="mt-1 text-sm text-slate-400">
          Choose from sixteen specialized writing workflows, configure audience and tone, then
          refine or send directly to Content Studio.
        </p>
      </div>

      {/* Writing Tool Selector */}
      <div className="flex flex-wrap gap-2">
        {WRITING_TOOLS.map((tool) => (
          <button
            key={tool}
            type="button"
            onClick={() => setSelectedTool(tool)}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
              selectedTool === tool
                ? 'bg-violet-600 text-white'
                : 'border border-white/8 bg-[#12141C] text-slate-300 hover:text-white'
            }`}
          >
            {tool}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Brief Form */}
        <form
          onSubmit={handleGenerate}
          className="space-y-4 rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-5"
        >
          <h2 className="font-display text-base font-semibold text-white">{selectedTool} Brief</h2>

          <div>
            <label htmlFor="writing-topic" className="mb-1.5 block text-xs font-medium text-slate-300">
              Topic or source text
            </label>
            <textarea
              id="writing-topic"
              required
              rows={4}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Describe what you want to write or paste text to rewrite, summarize, or proofread..."
              className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="writing-tone" className="mb-1.5 block text-xs font-medium text-slate-300">
                Tone
              </label>
              <select
                id="writing-tone"
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
              >
                {WRITING_TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="writing-length" className="mb-1.5 block text-xs font-medium text-slate-300">
                Desired length
              </label>
              <select
                id="writing-length"
                value={length}
                onChange={(e) => setLength(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
              >
                <option value="Short (150-300 words)">Short (150-300 words)</option>
                <option value="Medium (500-800 words)">Medium (500-800 words)</option>
                <option value="Long (1000-1500 words)">Long (1000-1500 words)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="writing-audience" className="mb-1.5 block text-xs font-medium text-slate-300">
                Target audience
              </label>
              <input
                id="writing-audience"
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                placeholder="e.g., SaaS founders"
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label htmlFor="writing-language" className="mb-1.5 block text-xs font-medium text-slate-300">
                Language
              </label>
              <input
                id="writing-language"
                type="text"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="English"
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="writing-keywords" className="mb-1.5 block text-xs font-medium text-slate-300">
              Keywords (optional)
            </label>
            <input
              id="writing-keywords"
              type="text"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="e.g., workflow automation, latency, observability"
              className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
            />
          </div>

          <div>
            <label htmlFor="writing-purpose" className="mb-1.5 block text-xs font-medium text-slate-300">
              Content purpose & special instructions
            </label>
            <input
              id="writing-purpose"
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g., Educate prospects and drive demo requests"
              className="mb-2 w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
            />
            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Extra constraints (e.g., include 3 bullet takeaways)"
              className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !topic.trim()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-violet-500 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>{loading ? 'Generating Draft...' : `Generate ${selectedTool}`}</span>
          </button>
        </form>

        {/* Output & Refinement Panel */}
        <div className="flex flex-col rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-4">
            <h2 className="font-display text-base font-semibold text-white">Generated Output</h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!output}
                onClick={async () => {
                  await navigator.clipboard.writeText(output);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1600);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/[0.06] disabled:opacity-40"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                disabled={!output}
                onClick={handleExportTxt}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/[0.06] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export TXT</span>
              </button>
              <button
                type="button"
                disabled={!output}
                onClick={() =>
                  saveContentToStudio({
                    title: topic.slice(0, 60) || selectedTool,
                    contentType: selectedTool.includes('Email')
                      ? 'Email'
                      : selectedTool.includes('Proposal')
                        ? 'Business Proposal'
                        : selectedTool.includes('Blog')
                          ? 'Blog Post'
                          : 'Article',
                    content: output,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-40"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>Save to Studio</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Post-generation Quick Transforms */}
          {output && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-b border-white/8 pb-4">
              {(
                [
                  ['rewrite', 'Rewrite'],
                  ['grammar', 'Fix Grammar'],
                  ['shorten', 'Shorten'],
                  ['expand', 'Expand'],
                  ['tone', `Apply ${tone} Tone`],
                ] as const
              ).map(([act, label]) => (
                <button
                  key={act}
                  type="button"
                  disabled={loading}
                  onClick={() => handleTransform(act)}
                  className="rounded-lg border border-white/10 bg-[#0B0C10] px-2.5 py-1 text-xs text-slate-300 hover:border-violet-500/40 hover:text-white disabled:opacity-40"
                >
                  {label}
                </button>
              ))}
              <div className="flex items-center gap-1">
                <select
                  aria-label="Translate Target Language"
                  value={translateTarget}
                  onChange={(e) => setTranslateTarget(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#0B0C10] px-2 py-1 text-xs text-slate-300 outline-none"
                >
                  <option value="Spanish">Spanish</option>
                  <option value="French">French</option>
                  <option value="German">German</option>
                  <option value="Arabic">Arabic</option>
                  <option value="Japanese">Japanese</option>
                  <option value="Urdu">Urdu</option>
                </select>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleTransform('translate')}
                  className="rounded-lg border border-white/10 bg-[#0B0C10] px-2.5 py-1 text-xs text-slate-300 hover:border-violet-500/40 hover:text-white disabled:opacity-40"
                >
                  Translate
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 flex-1 overflow-y-auto">
            {loading && !output ? (
              <div className="space-y-3 py-8">
                <div className="h-4 w-3/4 animate-pulse rounded bg-white/8" />
                <div className="h-4 w-full animate-pulse rounded bg-white/8" />
                <div className="h-4 w-5/6 animate-pulse rounded bg-white/8" />
              </div>
            ) : output ? (
              <MarkdownRenderer content={output} />
            ) : (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center text-center text-slate-400">
                <p className="text-sm font-medium text-slate-300">Ready to compose</p>
                <p className="mt-1 max-w-sm text-xs text-slate-500">
                  Fill out your topic and tone settings on the left, then generate a draft.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
