import { Shield } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ApiError, apiFetch } from '../../lib/api.ts';
import { PROMPT_CATEGORIES, type GeminiModelId, type SafeUser } from '../../types.ts';

interface AdminStatus {
  isAdmin: boolean;
  hasAdmin: boolean;
  passcodeConfigured: boolean;
}

interface AdminOverview {
  metrics: {
    totalUsers: number;
    activeUsers24h: number;
    totalRequests: number;
    errorCount: number;
    totalDocuments: number;
    totalConversations: number;
    totalPrompts: number;
    newsletterCount: number;
  };
  featureCounts: Record<string, number>;
  users: SafeUser[];
  recentErrors: Array<{
    id: string;
    toolName: string;
    model: string;
    errorMessage?: string;
    createdAt: string;
  }>;
  platformSettings: {
    allowSignups: boolean;
    maintenanceMode: boolean;
    defaultModel: GeminiModelId;
    freeDailyLimit: number;
    proDailyLimit: number;
    premiumDailyLimit: number;
  };
  geminiConfigured: boolean;
}

export function AdminView() {
  const { updateSessionToken, notify } = useAuth();
  const [status, setStatus] = useState<AdminStatus | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [passcode, setPasscode] = useState('');
  const [claimError, setClaimError] = useState<string | null>(null);

  // Curated prompt creation
  const [promptTitle, setPromptTitle] = useState('');
  const [promptCategory, setPromptCategory] = useState<string>(PROMPT_CATEGORIES[0]);
  const [promptTemplate, setPromptTemplate] = useState('');

  const loadAdmin = async () => {
    const st = await apiFetch<AdminStatus>('/api/admin/status');
    setStatus(st);
    if (st.isAdmin) {
      const ov = await apiFetch<AdminOverview>('/api/admin/overview');
      setOverview(ov);
    }
  };

  useEffect(() => {
    loadAdmin().catch(() => undefined);
  }, []);

  const handleClaimAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    try {
      const res = await apiFetch<{ user: SafeUser; token: string }>('/api/admin/claim', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      updateSessionToken(res.token, res.user);
      notify('success', 'Administrator access enabled.');
      await loadAdmin();
    } catch (err) {
      setClaimError(err instanceof ApiError ? err.message : 'Unable to verify admin access.');
    }
  };

  const handleUpdateUser = async (userId: string, patch: Record<string, string>) => {
    try {
      await apiFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      notify('success', 'User updated.');
      await loadAdmin();
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to update user.');
    }
  };

  const handleUpdateSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!overview) return;
    await apiFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(overview.platformSettings),
    });
    notify('success', 'Platform settings updated.');
  };

  const handleAddStarterPrompt = async (e: FormEvent) => {
    e.preventDefault();
    if (!promptTitle.trim() || !promptTemplate.trim()) return;
    await apiFetch('/api/admin/prompts', {
      method: 'POST',
      body: JSON.stringify({
        title: promptTitle.trim(),
        category: promptCategory,
        template: promptTemplate.trim(),
      }),
    });
    setPromptTitle('');
    setPromptTemplate('');
    notify('success', 'Starter prompt published.');
    await loadAdmin();
  };

  if (!status) {
    return <div className="h-48 animate-pulse rounded-2xl border border-white/8 bg-[#12141C]" />;
  }

  if (!status.isAdmin) {
    return (
      <div className="mx-auto max-w-md rounded-2xl border border-white/8 bg-[#12141C] p-6 sm:p-8">
        <Shield className="h-6 w-6 text-violet-300" />
        <h1 className="mt-3 font-display text-xl font-semibold text-white">Administrator Access</h1>
        <p className="mt-1.5 text-sm text-slate-400">
          {status.passcodeConfigured
            ? 'Enter the server ADMIN_PASSCODE to unlock administrator controls.'
            : !status.hasAdmin
              ? 'No administrator exists yet. Claim initial administrator ownership for this workspace.'
              : 'Administrator access is restricted to authorized workspace administrators.'}
        </p>

        {(status.passcodeConfigured || !status.hasAdmin) && (
          <form onSubmit={handleClaimAdmin} className="mt-5 space-y-4">
            {status.passcodeConfigured && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Admin Passcode
                </label>
                <input
                  type="password"
                  required
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>
            )}
            {claimError && (
              <p className="text-xs text-rose-400">{claimError}</p>
            )}
            <button
              type="submit"
              className="w-full rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-violet-500"
            >
              {status.passcodeConfigured ? 'Verify Admin Passcode' : 'Claim Administrator Role'}
            </button>
          </form>
        )}
      </div>
    );
  }

  if (!overview) return null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-semibold text-white">Admin Console</h1>
        <p className="mt-1 text-sm text-slate-400">
          Monitor platform usage, manage users and plans, configure limits, and curate starter prompts.
        </p>
      </div>

      {/* Metrics Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-5">
          <p className="text-xs text-slate-400">Registered Users</p>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-white">
            {overview.metrics.totalUsers}
          </p>
          <p className="mt-1 text-xs tabular-nums text-slate-500">
            {overview.metrics.activeUsers24h} active in last 24h
          </p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-5">
          <p className="text-xs text-slate-400">Total AI Requests</p>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-white">
            {overview.metrics.totalRequests}
          </p>
          <p className="mt-1 text-xs tabular-nums text-slate-500">
            {overview.metrics.errorCount} logged errors
          </p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-5">
          <p className="text-xs text-slate-400">Workspace Artifacts</p>
          <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-white">
            {overview.metrics.totalDocuments + overview.metrics.totalConversations}
          </p>
          <p className="mt-1 text-xs tabular-nums text-slate-500">
            {overview.metrics.totalDocuments} docs · {overview.metrics.totalConversations} chats
          </p>
        </div>
        <div className="rounded-2xl border border-white/8 bg-[#12141C] p-5">
          <p className="text-xs text-slate-400">Gemini API Configuration</p>
          <p className="mt-2 font-display text-xl font-semibold text-white">
            {overview.geminiConfigured ? 'Configured' : 'Key Missing'}
          </p>
          <p className="mt-1 text-xs tabular-nums text-slate-500">
            {overview.metrics.newsletterCount} newsletter subscribers
          </p>
        </div>
      </div>

      {/* User Management Table */}
      <div className="rounded-2xl border border-white/8 bg-[#12141C] p-6">
        <h2 className="font-display text-base font-semibold text-white">User & Plan Management</h2>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/8 text-slate-400">
              <tr>
                <th className="py-2 pr-4 font-medium">User</th>
                <th className="py-2 pr-4 font-medium">Role</th>
                <th className="py-2 pr-4 font-medium">Plan</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 text-right font-medium">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {overview.users.map((u) => (
                <tr key={u.id} className="text-slate-200">
                  <td className="py-3 pr-4">
                    <p className="font-medium text-white">{u.name}</p>
                    <p className="text-[11px] text-slate-400">{u.email}</p>
                  </td>
                  <td className="py-3 pr-4">
                    <select
                      value={u.role}
                      onChange={(e) => handleUpdateUser(u.id, { role: e.target.value })}
                      className="rounded-lg border border-white/10 bg-[#0B0C10] px-2 py-1 text-xs"
                    >
                      <option value="user">user</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="py-3 pr-4">
                    <select
                      value={u.plan}
                      onChange={(e) => handleUpdateUser(u.id, { plan: e.target.value })}
                      className="rounded-lg border border-white/10 bg-[#0B0C10] px-2 py-1 text-xs"
                    >
                      <option value="free">free</option>
                      <option value="pro">pro</option>
                      <option value="premium">premium</option>
                    </select>
                  </td>
                  <td className="py-3 pr-4">
                    <select
                      value={u.status}
                      onChange={(e) => handleUpdateUser(u.id, { status: e.target.value })}
                      className="rounded-lg border border-white/10 bg-[#0B0C10] px-2 py-1 text-xs"
                    >
                      <option value="active">active</option>
                      <option value="suspended">suspended</option>
                    </select>
                  </td>
                  <td className="py-3 text-right tabular-nums text-slate-400">
                    {new Date(u.createdAt).toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Platform Settings + Starter Prompt Curation */}
      <div className="grid gap-6 lg:grid-cols-12">
        <form
          onSubmit={handleUpdateSettings}
          className="space-y-4 rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-6"
        >
          <h2 className="font-display text-base font-semibold text-white">Platform Settings</h2>

          <label className="flex items-center gap-3 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={overview.platformSettings.allowSignups}
              onChange={(e) =>
                setOverview({
                  ...overview,
                  platformSettings: {
                    ...overview.platformSettings,
                    allowSignups: e.target.checked,
                  },
                })
              }
              className="h-4 w-4 rounded accent-violet-600"
            />
            <span>Allow new user registrations</span>
          </label>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-400">Free daily limit</label>
              <input
                type="number"
                min={1}
                value={overview.platformSettings.freeDailyLimit}
                onChange={(e) =>
                  setOverview({
                    ...overview,
                    platformSettings: {
                      ...overview.platformSettings,
                      freeDailyLimit: Number(e.target.value),
                    },
                  })
                }
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm tabular-nums text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Pro daily limit</label>
              <input
                type="number"
                min={1}
                value={overview.platformSettings.proDailyLimit}
                onChange={(e) =>
                  setOverview({
                    ...overview,
                    platformSettings: {
                      ...overview.platformSettings,
                      proDailyLimit: Number(e.target.value),
                    },
                  })
                }
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm tabular-nums text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-400">Premium daily limit</label>
              <input
                type="number"
                min={1}
                value={overview.platformSettings.premiumDailyLimit}
                onChange={(e) =>
                  setOverview({
                    ...overview,
                    platformSettings: {
                      ...overview.platformSettings,
                      premiumDailyLimit: Number(e.target.value),
                    },
                  })
                }
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm tabular-nums text-white"
              />
            </div>
          </div>

          <button
            type="submit"
            className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500"
          >
            Save Platform Settings
          </button>
        </form>

        <form
          onSubmit={handleAddStarterPrompt}
          className="space-y-4 rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-6"
        >
          <h2 className="font-display text-base font-semibold text-white">
            Publish Curated Starter Prompt
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              value={promptTitle}
              onChange={(e) => setPromptTitle(e.target.value)}
              placeholder="Prompt title"
              className="rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
            />
            <select
              value={promptCategory}
              onChange={(e) => setPromptCategory(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#0B0C10] px-3 py-2 text-sm text-white outline-none focus:border-violet-500"
            >
              {PROMPT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <textarea
            required
            rows={3}
            value={promptTemplate}
            onChange={(e) => setPromptTemplate(e.target.value)}
            placeholder="Act as a {ROLE}. Create..."
            className="w-full rounded-xl border border-white/10 bg-[#0B0C10] p-3 font-mono text-xs text-white outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-medium text-white hover:bg-violet-500"
          >
            Publish to Starter Library
          </button>
        </form>
      </div>

      {/* Error Monitoring */}
      <div className="rounded-2xl border border-white/8 bg-[#12141C] p-6">
        <h2 className="font-display text-base font-semibold text-white">API Error Monitoring</h2>
        {overview.recentErrors.length === 0 ? (
          <p className="mt-3 text-xs text-slate-400">No AI API errors recorded.</p>
        ) : (
          <ul className="mt-4 divide-y divide-white/6 text-xs">
            {overview.recentErrors.map((err) => (
              <li key={err.id} className="flex items-center justify-between gap-4 py-2.5">
                <div className="min-w-0">
                  <p className="font-medium text-rose-200">
                    {err.toolName} · {err.model}
                  </p>
                  <p className="truncate text-slate-400">{err.errorMessage}</p>
                </div>
                <span className="shrink-0 tabular-nums text-slate-500">
                  {new Date(err.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
