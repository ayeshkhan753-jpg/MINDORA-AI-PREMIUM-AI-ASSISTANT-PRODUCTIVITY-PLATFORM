import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  FileText,
  FolderPlus,
  MessageSquarePlus,
  PenTool,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import type { ActivityItem, ConversationSummary, DocumentItem, Project } from '../../types.ts';

interface DashboardData {
  stats: {
    conversationsCount: number;
    documentsCount: number;
    projectsCount: number;
    savedPromptsCount: number;
    todayUsage: number;
    dailyLimit: number;
    totalRequests: number;
  };
  recentConversations: ConversationSummary[];
  recentDocuments: Array<Omit<DocumentItem, 'versions'>>;
  projects: Project[];
  activities: ActivityItem[];
  toolCounts: Record<string, number>;
  geminiConfigured: boolean;
}

export function DashboardView() {
  const { user, setActiveSection, setPendingStudioDocId } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DashboardData>('/api/dashboard')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 animate-pulse rounded-2xl border border-white/8 bg-[#12141C]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-2xl border border-white/8 bg-[#12141C]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-sm text-rose-200">
        {error || 'Failed to load dashboard.'}
      </div>
    );
  }

  const quotaPct = Math.min(
    100,
    Math.round((data.stats.todayUsage / Math.max(1, data.stats.dailyLimit)) * 100)
  );

  return (
    <div className="space-y-8">
      {/* Welcome & Quick Actions */}
      <div className="flex flex-col justify-between gap-6 rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-medium text-violet-300">
            Personal Workspace · {user?.plan.toUpperCase()} Plan
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Welcome back, {user?.name}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Manage conversations, writing drafts, prompt templates, and active projects from one hub.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setActiveSection('chat')}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-violet-500"
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span>Start New Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('writing')}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-white/12 bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08]"
          >
            <PenTool className="h-4 w-4" />
            <span>Write Something</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('prompts')}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-white/12 bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08]"
          >
            <BookOpen className="h-4 w-4" />
            <span>Explore Prompts</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSection('workspace')}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl border border-white/12 bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.08]"
          >
            <FolderPlus className="h-4 w-4" />
            <span>Create Project</span>
          </button>
        </div>
      </div>

      {!data.geminiConfigured && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <div>
            <p className="font-medium">Gemini API key is not configured on the server</p>
            <p className="mt-0.5 text-xs text-amber-200/80">
              Add <span className="font-mono">GEMINI_API_KEY</span> in Settings &gt; Secrets to
              enable live AI chat, writing generation, and AI Hub tools. Document management,
              prompt organization, and projects remain active.
            </p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-5">
          <p className="text-xs text-slate-400">Conversations</p>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-white">
            {data.stats.conversationsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Saved chat threads</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-5">
          <p className="text-xs text-slate-400">Studio Documents</p>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-white">
            {data.stats.documentsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Drafts & articles</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-5">
          <p className="text-xs text-slate-400">Saved Prompts</p>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-white">
            {data.stats.savedPromptsCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">Custom & favorited templates</p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Daily AI Quota</span>
            <span className="tabular-nums text-violet-300">
              {data.stats.todayUsage} / {data.stats.dailyLimit}
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/8">
            <div
              className="h-full rounded-full bg-violet-500 transition-all"
              style={{ width: `${quotaPct}%` }}
            />
          </div>
          <p className="mt-2 text-xs tabular-nums text-slate-500">
            {data.stats.totalRequests} lifetime requests
          </p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Conversations */}
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Recent Conversations</h2>
            <button
              type="button"
              onClick={() => setActiveSection('chat')}
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-violet-200"
            >
              <span>Open Chat</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {data.recentConversations.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-white/10 p-6 text-center">
              <p className="text-sm text-slate-400">No conversations yet.</p>
              <button
                type="button"
                onClick={() => setActiveSection('chat')}
                className="mt-3 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-500"
              >
                Start First Conversation
              </button>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-white/6">
              {data.recentConversations.map((conv) => (
                <li key={conv.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{conv.title}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {conv.model} · {new Date(conv.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSection('chat')}
                    className="shrink-0 text-xs font-medium text-violet-300 hover:text-violet-200"
                  >
                    Resume
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Documents */}
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Recent Documents</h2>
            <button
              type="button"
              onClick={() => setActiveSection('studio')}
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-300 hover:text-violet-200"
            >
              <span>Open Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {data.recentDocuments.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-white/10 p-6 text-center">
              <p className="text-sm text-slate-400">No studio documents created yet.</p>
              <button
                type="button"
                onClick={() => setActiveSection('studio')}
                className="mt-3 rounded-lg bg-violet-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-violet-500"
              >
                Create First Document
              </button>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-white/6">
              {data.recentDocuments.map((doc) => (
                <li key={doc.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{doc.title}</p>
                      <p className="mt-0.5 text-xs tabular-nums text-slate-400">
                        {doc.contentType} · {doc.wordCount} words
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPendingStudioDocId(doc.id);
                      setActiveSection('studio');
                    }}
                    className="shrink-0 text-xs font-medium text-violet-300 hover:text-violet-200"
                  >
                    Edit
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Projects */}
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Active Projects</h2>
            <button
              type="button"
              onClick={() => setActiveSection('workspace')}
              className="text-xs font-medium text-violet-300 hover:text-violet-200"
            >
              Manage all
            </button>
          </div>
          {data.projects.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">No projects created yet.</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {data.projects.map((proj) => (
                <button
                  key={proj.id}
                  type="button"
                  onClick={() => setActiveSection('workspace')}
                  className="rounded-xl border border-white/8 bg-[#0B0C10] p-4 text-left transition-colors hover:border-violet-500/40"
                >
                  <p className="truncate text-sm font-medium text-white">{proj.name}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                    {proj.description || 'Workspace project'}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-6">
          <h2 className="font-display text-lg font-semibold text-white">Recent Activity</h2>
          {data.activities.length === 0 ? (
            <p className="mt-4 text-sm text-slate-400">Activity will appear as you create.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {data.activities.slice(0, 6).map((act) => (
                <li
                  key={act.id}
                  className="flex items-center justify-between gap-4 border-b border-white/6 pb-2.5 text-xs last:border-0 last:pb-0"
                >
                  <span className="truncate text-slate-300">
                    <span className="text-slate-400">{act.action}:</span> {act.targetTitle}
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-500">
                    {new Date(act.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
