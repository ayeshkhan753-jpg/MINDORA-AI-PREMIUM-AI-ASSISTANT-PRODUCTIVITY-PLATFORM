import { Check, Copy, FilePlus2, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ApiError, apiFetch } from '../../lib/api.ts';
import { AI_HUB_TOOLS, type AIHubTool } from '../../types.ts';
import { MarkdownRenderer } from '../MarkdownRenderer.tsx';

export function ToolsHubView() {
  const { settings, saveContentToStudio } = useAuth();
  const [selectedTool, setSelectedTool] = useState<AIHubTool>(AI_HUB_TOOLS[0]);
  const [input, setInput] = useState('');
  const [extra, setExtra] = useState('');
  const [output, setOutput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectTool = (tool: AIHubTool) => {
    setSelectedTool(tool);
    setOutput('');
    setError(null);
  };

  const handleRun = async (e: FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ output: string }>(`/api/tools/${selectedTool.id}`, {
        method: 'POST',
        body: JSON.stringify({
          input: input.trim(),
          extra: extra.trim(),
          model: settings?.defaultModel,
        }),
      });
      setOutput(res.output);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to execute tool.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-white">AI Tools Hub</h1>
        <p className="mt-1 text-sm text-slate-400">
          Twelve purpose-built AI utilities with dedicated backend endpoints.
        </p>
      </div>

      {/* Tool Grid */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {AI_HUB_TOOLS.map((tool) => (
          <button
            key={tool.id}
            type="button"
            onClick={() => handleSelectTool(tool)}
            className={`rounded-2xl border p-4 text-left transition-colors ${
              selectedTool.id === tool.id
                ? 'border-violet-500 bg-violet-600/15'
                : 'border-white/8 bg-[#12141C] hover:border-white/20'
            }`}
          >
            <p className="text-[11px] text-slate-400">{tool.category}</p>
            <p className="mt-1 font-display text-sm font-semibold text-white">{tool.name}</p>
            <p className="mt-1 line-clamp-2 text-xs text-slate-400">{tool.description}</p>
          </button>
        ))}
      </div>

      {/* Active Tool Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleRun}
          className="space-y-4 rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-5"
        >
          <div>
            <p className="text-xs text-violet-300">{selectedTool.category}</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-white">
              {selectedTool.name}
            </h2>
            <p className="mt-1 text-xs text-slate-400">{selectedTool.description}</p>
          </div>

          <div>
            <label htmlFor="tool-input" className="mb-1.5 block text-xs font-medium text-slate-300">
              {selectedTool.inputLabel}
            </label>
            <textarea
              id="tool-input"
              required
              rows={6}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={selectedTool.placeholder}
              className="w-full rounded-xl border border-white/10 bg-[#0B0C10] p-3.5 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
            />
          </div>

          <div>
            <label htmlFor="tool-extra" className="mb-1.5 block text-xs font-medium text-slate-300">
              Additional options (language, framework, target audience)
            </label>
            <input
              id="tool-extra"
              type="text"
              value={extra}
              onChange={(e) => setExtra(e.target.value)}
              placeholder="Optional constraints or target format..."
              className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>{loading ? 'Processing...' : `Run ${selectedTool.name}`}</span>
          </button>
        </form>

        <div className="flex flex-col rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-white/8 pb-4">
            <h3 className="font-display text-base font-semibold text-white">Result</h3>
            <div className="flex items-center gap-2">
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
                onClick={() =>
                  saveContentToStudio({
                    title: `${selectedTool.name} Output`,
                    contentType: 'Study Notes',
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

          <div className="mt-4 flex-1 overflow-y-auto">
            {loading && !output ? (
              <div className="space-y-3 py-8">
                <div className="h-4 w-2/3 animate-pulse rounded bg-white/8" />
                <div className="h-4 w-full animate-pulse rounded bg-white/8" />
                <div className="h-4 w-4/5 animate-pulse rounded bg-white/8" />
              </div>
            ) : output ? (
              <MarkdownRenderer content={output} />
            ) : (
              <div className="flex h-full min-h-[260px] items-center justify-center text-center text-xs text-slate-500">
                Select a tool and provide input to generate structured output.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
