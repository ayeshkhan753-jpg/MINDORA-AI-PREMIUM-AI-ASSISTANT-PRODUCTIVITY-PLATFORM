import {
  Check,
  Copy,
  CopyPlus,
  Download,
  Eye,
  FileDown,
  History,
  PenLine,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ApiError, apiFetch, downloadAuthorizedFile } from '../../lib/api.ts';
import { STUDIO_CONTENT_TYPES, type DocumentItem, type Project } from '../../types.ts';
import { MarkdownRenderer } from '../MarkdownRenderer.tsx';

export function ContentStudioView() {
  const { notify, pendingStudioDocId, setPendingStudioDocId, settings } = useAuth();
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [contentType, setContentType] = useState<string>(STUDIO_CONTENT_TYPES[0]);
  const [projectId, setProjectId] = useState<string>('');
  const [content, setContent] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [savingState, setSavingState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [aiBusy, setAiBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const autosaveTimerRef = useRef<number | null>(null);

  const loadStudio = async () => {
    const [docsRes, wsRes] = await Promise.all([
      apiFetch<{ documents: DocumentItem[] }>('/api/documents'),
      apiFetch<{ projects: Project[] }>('/api/workspace'),
    ]);
    setDocuments(docsRes.documents);
    setProjects(wsRes.projects);
    if (pendingStudioDocId) {
      const target = docsRes.documents.find((d) => d.id === pendingStudioDocId);
      if (target) {
        selectDocument(target);
        setPendingStudioDocId(null);
        return;
      }
    }
    if (!activeId && docsRes.documents.length > 0) {
      selectDocument(docsRes.documents[0]);
    }
  };

  useEffect(() => {
    loadStudio().catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectDocument = (doc: DocumentItem) => {
    setActiveId(doc.id);
    setTitle(doc.title);
    setContentType(doc.contentType);
    setProjectId(doc.projectId ?? '');
    setContent(doc.content);
    setSavingState('idle');
  };

  const activeDoc = documents.find((d) => d.id === activeId) ?? null;

  const handleCreateDocument = async () => {
    try {
      const res = await apiFetch<{ document: DocumentItem }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify({
          title: 'Untitled Document',
          contentType: STUDIO_CONTENT_TYPES[0],
          content: '',
        }),
      });
      setDocuments((prev) => [res.document, ...prev]);
      selectDocument(res.document);
      notify('success', 'New studio document created.');
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to create document.');
    }
  };

  const persistDocument = async (createSnapshot = false, snapshotNote = 'Checkpoint') => {
    if (!activeId) return;
    setSavingState('saving');
    try {
      const res = await apiFetch<{ document: DocumentItem }>(`/api/documents/${activeId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          title: title.trim() || 'Untitled Document',
          contentType,
          projectId: projectId || null,
          content,
          createSnapshot,
          snapshotNote,
        }),
      });
      setDocuments((prev) => prev.map((d) => (d.id === activeId ? res.document : d)));
      setSavingState('saved');
      if (createSnapshot) notify('success', 'Version snapshot saved.');
    } catch {
      setSavingState('idle');
    }
  };

  // Debounced autosave
  useEffect(() => {
    if (!activeId) return;
    const current = documents.find((d) => d.id === activeId);
    if (
      current &&
      current.title === title &&
      current.content === content &&
      current.contentType === contentType &&
      (current.projectId ?? '') === projectId
    ) {
      return;
    }
    if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = window.setTimeout(() => {
      persistDocument(false);
    }, 900);
    return () => {
      if (autosaveTimerRef.current) window.clearTimeout(autosaveTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, content, contentType, projectId, activeId]);

  const handleDuplicate = async () => {
    if (!activeId) return;
    const res = await apiFetch<{ document: DocumentItem }>(`/api/documents/${activeId}/duplicate`, {
      method: 'POST',
    });
    setDocuments((prev) => [res.document, ...prev]);
    selectDocument(res.document);
    notify('success', 'Document duplicated.');
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/documents/${id}`, { method: 'DELETE' });
    setDocuments((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (activeId === id) {
        if (next[0]) selectDocument(next[0]);
        else {
          setActiveId(null);
          setTitle('');
          setContent('');
        }
      }
      return next;
    });
    notify('info', 'Document deleted.');
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!activeId) return;
    const res = await apiFetch<{ document: DocumentItem }>(`/api/documents/${activeId}/restore`, {
      method: 'POST',
      body: JSON.stringify({ versionId }),
    });
    setDocuments((prev) => prev.map((d) => (d.id === activeId ? res.document : d)));
    selectDocument(res.document);
    notify('success', 'Restored selected version.');
  };

  const handleAiAssist = async (mode: 'continue' | 'polish' | 'expand' | 'outline') => {
    if (!activeId || aiBusy) return;
    setAiBusy(true);
    try {
      const res = await apiFetch<{ suggestion: string }>(`/api/documents/${activeId}/assist`, {
        method: 'POST',
        body: JSON.stringify({ mode, content, model: settings?.defaultModel }),
      });
      if (mode === 'polish' || mode === 'expand') {
        setContent(res.suggestion);
      } else {
        setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${res.suggestion}` : res.suggestion));
      }
      notify('success', `Applied AI ${mode} assist.`);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'AI assist failed.');
    } finally {
      setAiBusy(false);
    }
  };

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;

  return (
    <div className="grid h-[calc(100vh-8.5rem)] min-h-[560px] gap-4 lg:grid-cols-12">
      {/* Left Documents Sidebar */}
      <aside className="flex flex-col overflow-hidden rounded-2xl border border-white/8 bg-[#12141C] lg:col-span-3">
        <div className="flex items-center justify-between border-b border-white/8 p-4">
          <h2 className="font-display text-sm font-semibold text-white">Studio Documents</h2>
          <button
            type="button"
            onClick={handleCreateDocument}
            className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {documents.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-500">
              No drafts yet. Create a document to start writing.
            </div>
          ) : (
            documents.map((doc) => (
              <div
                key={doc.id}
                className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 transition-colors ${
                  activeId === doc.id
                    ? 'bg-violet-600/20 text-white'
                    : 'text-slate-300 hover:bg-white/[0.04]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectDocument(doc)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-xs font-medium">{doc.title}</p>
                  <p className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                    {doc.contentType} · {doc.wordCount} words
                  </p>
                </button>
                <button
                  type="button"
                  aria-label="Delete document"
                  onClick={() => handleDelete(doc.id)}
                  className="rounded p-1 text-slate-500 opacity-0 transition-opacity hover:bg-rose-500/20 hover:text-rose-300 group-hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Main Editor */}
      <section className="flex flex-col overflow-hidden rounded-2xl border border-white/8 bg-[#12141C] lg:col-span-9">
        {!activeDoc ? (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
            <h2 className="font-display text-xl font-semibold text-white">Content Creation Studio</h2>
            <p className="mt-2 max-w-md text-sm text-slate-400">
              Draft articles, proposals, emails, and study notes with inline AI assistance, version
              history, and PDF exports.
            </p>
            <button
              type="button"
              onClick={handleCreateDocument}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-violet-500"
            >
              <Plus className="h-4 w-4" />
              <span>Create First Document</span>
            </button>
          </div>
        ) : (
          <>
            {/* Top Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 px-5 py-3.5">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5">
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  aria-label="Document title"
                  className="min-w-[180px] flex-1 bg-transparent font-display text-base font-semibold text-white outline-none"
                />
                <select
                  aria-label="Content type"
                  value={contentType}
                  onChange={(e) => setContentType(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#0B0C10] px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                >
                  {STUDIO_CONTENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Assign project"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#0B0C10] px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                >
                  <option value="">No Project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs tabular-nums text-slate-400">
                  {wordCount} words ·{' '}
                  {savingState === 'saving'
                    ? 'Saving...'
                    : savingState === 'saved'
                      ? 'Autosaved'
                      : 'Ready'}
                </span>

                <button
                  type="button"
                  onClick={() => persistDocument(true, 'Manual checkpoint')}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Snapshot</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowHistory((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs ${
                    showHistory
                      ? 'border-violet-500 bg-violet-600/20 text-violet-200'
                      : 'border-white/10 text-slate-200 hover:bg-white/[0.06]'
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  <span>History ({activeDoc.versions.length})</span>
                </button>

                <button
                  type="button"
                  onClick={handleDuplicate}
                  title="Duplicate document"
                  className="rounded-lg border border-white/10 p-1.5 text-slate-300 hover:bg-white/[0.06]"
                >
                  <CopyPlus className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(content);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadAuthorizedFile(
                      `/api/documents/${activeDoc.id}/export/txt`,
                      `${title || 'document'}.txt`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>TXT</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    downloadAuthorizedFile(
                      `/api/documents/${activeDoc.id}/export/pdf`,
                      `${title || 'document'}.pdf`
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-violet-500"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>Export PDF</span>
                </button>
              </div>
            </div>

            {/* AI Assist & View Mode Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 bg-[#0E1016] px-5 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-violet-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>AI Assist:</span>
                </span>
                {(
                  [
                    ['outline', 'Outline'],
                    ['continue', 'Continue Writing'],
                    ['polish', 'Polish Prose'],
                    ['expand', 'Expand Draft'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    disabled={aiBusy}
                    onClick={() => handleAiAssist(mode)}
                    className="rounded-lg border border-white/10 bg-[#12141C] px-2.5 py-1 text-xs text-slate-300 hover:border-violet-500/40 hover:text-white disabled:opacity-40"
                  >
                    {aiBusy ? 'Working...' : label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 rounded-lg bg-[#0B0C10] p-1">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                    !previewMode ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <PenLine className="h-3 w-3" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode(true)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                    previewMode ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Eye className="h-3 w-3" />
                  <span>Preview</span>
                </button>
              </div>
            </div>

            {/* Editor + Optional Version History Drawer */}
            <div className="flex flex-1 overflow-hidden">
              <div className="flex-1 overflow-y-auto p-6">
                {previewMode ? (
                  content.trim() ? (
                    <MarkdownRenderer content={content} />
                  ) : (
                    <p className="text-sm text-slate-500">Nothing to preview yet.</p>
                  )
                ) : (
                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    placeholder="Start writing in Markdown or plain text, or use AI Assist above to generate an outline..."
                    className="h-full min-h-[380px] w-full resize-none bg-transparent text-sm leading-relaxed text-slate-100 placeholder-slate-600 outline-none"
                  />
                )}
              </div>

              {showHistory && (
                <aside className="w-72 shrink-0 overflow-y-auto border-l border-white/8 bg-[#0E1016] p-4">
                  <h3 className="font-display text-xs font-semibold text-white">Version History</h3>
                  {activeDoc.versions.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      Click Snapshot to save a restore point.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2.5">
                      {activeDoc.versions.map((ver) => (
                        <li
                          key={ver.id}
                          className="rounded-xl border border-white/8 bg-[#12141C] p-3 text-xs"
                        >
                          <p className="font-medium text-white">{ver.note}</p>
                          <p className="mt-0.5 tabular-nums text-[11px] text-slate-500">
                            {new Date(ver.savedAt).toLocaleString()}
                          </p>
                          <button
                            type="button"
                            onClick={() => handleRestoreVersion(ver.id)}
                            className="mt-2 inline-flex items-center gap-1 text-violet-300 hover:text-violet-200"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Restore</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </aside>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
