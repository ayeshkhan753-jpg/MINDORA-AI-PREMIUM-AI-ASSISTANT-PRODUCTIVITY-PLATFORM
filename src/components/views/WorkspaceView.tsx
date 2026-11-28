import {
  Edit3,
  FileText,
  Folder,
  FolderPlus,
  MessageSquare,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ApiError, apiFetch } from '../../lib/api.ts';
import type {
  ConversationSummary,
  DocumentItem,
  Project,
  ProjectFolder,
  PromptItem,
} from '../../types.ts';

interface WorkspaceData {
  projects: Project[];
  folders: ProjectFolder[];
  documents: Array<Omit<DocumentItem, 'versions'>>;
  conversations: ConversationSummary[];
  prompts: PromptItem[];
}

export function WorkspaceView({ initialTab = 'projects' }: { initialTab?: 'projects' | 'history' | 'documents' }) {
  const { notify, setActiveSection, setPendingStudioDocId } = useAuth();
  const [data, setData] = useState<WorkspaceData | null>(null);
  const [tab, setTab] = useState<'projects' | 'history' | 'documents'>(initialTab);
  const [search, setSearch] = useState('');
  const [newProjName, setNewProjName] = useState('');
  const [newProjDesc, setNewProjDesc] = useState('');
  const [renamingProjId, setRenamingProjId] = useState<string | null>(null);
  const [renameProjValue, setRenameProjValue] = useState('');
  const [folderInputs, setFolderInputs] = useState<Record<string, string>>({});

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadWorkspace = async () => {
    const res = await apiFetch<WorkspaceData>('/api/workspace');
    setData(res);
  };

  useEffect(() => {
    loadWorkspace().catch(() => undefined);
  }, []);

  const handleCreateProject = async (e: FormEvent) => {
    e.preventDefault();
    if (!newProjName.trim()) return;
    try {
      await apiFetch('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ name: newProjName.trim(), description: newProjDesc.trim() }),
      });
      setNewProjName('');
      setNewProjDesc('');
      notify('success', 'Project created.');
      await loadWorkspace();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to create project.');
    }
  };

  const handleRenameProject = async (id: string) => {
    if (!renameProjValue.trim()) {
      setRenamingProjId(null);
      return;
    }
    await apiFetch(`/api/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: renameProjValue.trim() }),
    });
    setRenamingProjId(null);
    await loadWorkspace();
  };

  const handleDeleteProject = async (id: string) => {
    await apiFetch(`/api/projects/${id}`, { method: 'DELETE' });
    notify('info', 'Project deleted.');
    await loadWorkspace();
  };

  const handleCreateFolder = async (projectId: string) => {
    const name = (folderInputs[projectId] ?? '').trim();
    if (!name) return;
    await apiFetch('/api/folders', {
      method: 'POST',
      body: JSON.stringify({ projectId, name }),
    });
    setFolderInputs((prev) => ({ ...prev, [projectId]: '' }));
    await loadWorkspace();
  };

  const handleDeleteFolder = async (folderId: string) => {
    await apiFetch(`/api/folders/${folderId}`, { method: 'DELETE' });
    await loadWorkspace();
  };

  const q = search.trim().toLowerCase();

  const filteredProjects = useMemo(() => {
    if (!data) return [];
    if (!q) return data.projects;
    return data.projects.filter(
      (p) => p.name.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
    );
  }, [data, q]);

  const filteredConversations = useMemo(() => {
    if (!data) return [];
    if (!q) return data.conversations;
    return data.conversations.filter((c) => c.title.toLowerCase().includes(q));
  }, [data, q]);

  const filteredDocuments = useMemo(() => {
    if (!data) return [];
    if (!q) return data.documents;
    return data.documents.filter(
      (d) => d.title.toLowerCase().includes(q) || d.content.toLowerCase().includes(q)
    );
  }, [data, q]);

  if (!data) {
    return <div className="h-48 animate-pulse rounded-2xl border border-white/8 bg-[#12141C]" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">My Workspace</h1>
          <p className="mt-1 text-sm text-slate-400">
            Organize private projects, folders, saved studio documents, and conversation history.
          </p>
        </div>

        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search workspace..."
            className="w-full rounded-xl border border-white/10 bg-[#12141C] py-2 pl-10 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-violet-500"
          />
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-1 rounded-xl border border-white/8 bg-[#12141C] p-1 w-fit">
        {(
          [
            ['projects', `Projects (${data.projects.length})`],
            ['documents', `Documents (${data.documents.length})`],
            ['history', `Conversation History (${data.conversations.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`whitespace-nowrap rounded-lg px-4 py-1.5 text-xs font-medium transition-colors ${
              tab === key ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'projects' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateProject}
            className="space-y-4 rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-4 h-fit"
          >
            <h2 className="font-display text-base font-semibold text-white">Create Project</h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Project name</label>
              <input
                required
                value={newProjName}
                onChange={(e) => setNewProjName(e.target.value)}
                placeholder="e.g., Q2 Product Launch"
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Description</label>
              <textarea
                rows={3}
                value={newProjDesc}
                onChange={(e) => setNewProjDesc(e.target.value)}
                placeholder="Goals, deliverables, or client scope..."
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-violet-500"
            >
              <Plus className="h-4 w-4" />
              <span>Create Project</span>
            </button>
          </form>

          <div className="space-y-4 lg:col-span-8">
            {filteredProjects.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 p-10 text-center text-sm text-slate-400">
                No projects match your search.
              </div>
            ) : (
              filteredProjects.map((proj) => {
                const projFolders = data.folders.filter((f) => f.projectId === proj.id);
                const projDocs = data.documents.filter((d) => d.projectId === proj.id);
                return (
                  <div
                    key={proj.id}
                    className="rounded-2xl border border-white/8 bg-[#12141C] p-6"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        {renamingProjId === proj.id ? (
                          <input
                            autoFocus
                            value={renameProjValue}
                            onChange={(e) => setRenameProjValue(e.target.value)}
                            onBlur={() => handleRenameProject(proj.id)}
                            onKeyDown={(e) => e.key === 'Enter' && handleRenameProject(proj.id)}
                            className="rounded-lg bg-[#0B0C10] px-3 py-1 text-base font-semibold text-white outline-none ring-1 ring-violet-500"
                          />
                        ) : (
                          <h3 className="font-display text-lg font-semibold text-white">
                            {proj.name}
                          </h3>
                        )}
                        <p className="mt-1 text-xs text-slate-400">
                          {proj.description || 'Workspace container'} ·{' '}
                          <span className="tabular-nums">{projDocs.length} documents</span> ·{' '}
                          <span className="tabular-nums">{projFolders.length} folders</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingProjId(proj.id);
                            setRenameProjValue(proj.name);
                          }}
                          aria-label="Rename project"
                          className="rounded-lg p-2 text-slate-400 hover:bg-white/8 hover:text-white"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProject(proj.id)}
                          aria-label="Delete project"
                          className="rounded-lg p-2 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Folders inside project */}
                    <div className="mt-4 border-t border-white/8 pt-4">
                      <div className="flex flex-wrap items-center gap-2">
                        {projFolders.map((folder) => (
                          <div
                            key={folder.id}
                            className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-[#0B0C10] px-3 py-1.5 text-xs text-slate-200"
                          >
                            <Folder className="h-3.5 w-3.5 text-violet-400" />
                            <span>{folder.name}</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteFolder(folder.id)}
                              aria-label="Delete folder"
                              className="text-slate-500 hover:text-rose-300"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                        <div className="flex items-center gap-1.5">
                          <input
                            value={folderInputs[proj.id] ?? ''}
                            onChange={(e) =>
                              setFolderInputs((prev) => ({ ...prev, [proj.id]: e.target.value }))
                            }
                            onKeyDown={(e) => e.key === 'Enter' && handleCreateFolder(proj.id)}
                            placeholder="New folder..."
                            className="w-32 rounded-lg border border-white/10 bg-[#0B0C10] px-2.5 py-1 text-xs text-white outline-none focus:border-violet-500"
                          />
                          <button
                            type="button"
                            onClick={() => handleCreateFolder(proj.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs text-slate-300 hover:bg-white/[0.06]"
                          >
                            <FolderPlus className="h-3.5 w-3.5" />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-6">
          {filteredDocuments.length === 0 ? (
            <p className="text-sm text-slate-400">No documents found.</p>
          ) : (
            <div className="divide-y divide-white/8">
              {filteredDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-4 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <FileText className="h-4 w-4 shrink-0 text-violet-300" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{doc.title}</p>
                      <p className="text-xs tabular-nums text-slate-400">
                        {doc.contentType} · {doc.wordCount} words · Updated{' '}
                        {new Date(doc.updatedAt).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingStudioDocId(doc.id);
                      setActiveSection('studio');
                    }}
                    className="shrink-0 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
                  >
                    Open in Studio
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-6">
          {filteredConversations.length === 0 ? (
            <p className="text-sm text-slate-400">No conversations recorded yet.</p>
          ) : (
            <div className="divide-y divide-white/8">
              {filteredConversations.map((conv) => (
                <div
                  key={conv.id}
                  className="flex items-center justify-between gap-4 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <MessageSquare className="h-4 w-4 shrink-0 text-violet-300" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{conv.title}</p>
                      <p className="text-xs text-slate-400">
                        {conv.model} · {conv.responseLength} ·{' '}
                        {new Date(conv.updatedAt).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSection('chat')}
                    className="shrink-0 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/[0.06]"
                  >
                    Open Chat
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
