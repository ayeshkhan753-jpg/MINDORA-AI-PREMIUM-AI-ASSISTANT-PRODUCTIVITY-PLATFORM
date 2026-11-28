import { Check, Lock, UserCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext.tsx';
import { ApiError, apiFetch } from '../../lib/api.ts';
import {
  AVATAR_ELENA_PATH,
  AVATAR_MARCUS_PATH,
  AVATAR_SARAH_PATH,
  WRITING_TONES,
  type GeminiModelId,
  type UserSettings,
} from '../../types.ts';

interface UsageData {
  quota: { allowed: boolean; used: number; limit: number };
  plan: string;
  records: Array<{
    id: string;
    feature: string;
    toolName: string;
    model: string;
    status: string;
    createdAt: string;
  }>;
}

export function ProfileSettingsView({
  initialTab = 'profile',
}: {
  initialTab?: 'profile' | 'settings' | 'pricing';
}) {
  const { user, settings, refreshUser, notify } = useAuth();
  const [tab, setTab] = useState<'profile' | 'settings' | 'pricing'>(initialTab);

  // Profile fields
  const [name, setName] = useState(user?.name ?? '');
  const [jobTitle, setJobTitle] = useState(user?.jobTitle ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl ?? '');

  // Password fields
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Settings fields
  const [defaultModel, setDefaultModel] = useState<GeminiModelId>(
    settings?.defaultModel ?? 'gemini-4-hydrogen'
  );
  const [defaultTone, setDefaultTone] = useState(settings?.defaultTone ?? 'Professional');
  const [defaultLength, setDefaultLength] = useState<'concise' | 'balanced' | 'detailed'>(
    settings?.defaultLength ?? 'balanced'
  );
  const [emailNotifications, setEmailNotifications] = useState(
    settings?.emailNotifications ?? true
  );

  // Usage data
  const [usageData, setUsageData] = useState<UsageData | null>(null);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    apiFetch<UsageData>('/api/usage')
      .then(setUsageData)
      .catch(() => undefined);
  }, []);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, jobTitle, bio, avatarUrl }),
      });
      await refreshUser();
      notify('success', 'Profile updated.');
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to update profile.');
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      notify('success', res.message);
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to change password.');
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch<{ settings: UserSettings }>('/api/auth/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          defaultModel,
          defaultTone,
          defaultLength,
          emailNotifications,
        }),
      });
      await refreshUser();
      notify('success', 'Preferences saved.');
    } catch (err) {
      notify('error', err instanceof ApiError ? err.message : 'Unable to save settings.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-white">Account & Preferences</h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage your profile, security credentials, AI defaults, and daily usage quota.
        </p>
      </div>

      <div className="flex w-fit items-center gap-1 rounded-xl border border-white/8 bg-[#12141C] p-1">
        {(
          [
            ['profile', 'User Profile'],
            ['settings', 'AI & Workspace Settings'],
            ['pricing', 'Plans & Usage'],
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

      {tab === 'profile' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveProfile}
            className="space-y-4 rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-7"
          >
            <div className="flex items-center gap-4 border-b border-white/8 pb-4">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={name}
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 rounded-full object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-violet-600/25 font-display text-lg font-semibold text-violet-200">
                  {name.slice(0, 1).toUpperCase()}
                </div>
              )}
              <div>
                <p className="font-display text-base font-semibold text-white">{user?.name}</p>
                <p className="text-xs text-slate-400">
                  {user?.email} · {user?.role} · {user?.plan} plan
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Display name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Role / Title</label>
                <input
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g., Product Engineer"
                  className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">Bio</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell Mindora about your focus areas..."
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Avatar preset or image URL
              </label>
              <div className="mb-2 flex items-center gap-2">
                {[AVATAR_SARAH_PATH, AVATAR_MARCUS_PATH, AVATAR_ELENA_PATH].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAvatarUrl(preset)}
                    className={`overflow-hidden rounded-full border-2 ${
                      avatarUrl === preset ? 'border-violet-500' : 'border-transparent'
                    }`}
                  >
                    <img
                      src={preset}
                      alt="Avatar preset"
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 object-cover"
                    />
                  </button>
                ))}
              </div>
              <input
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2 text-xs text-white outline-none focus:border-violet-500"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-violet-500"
            >
              <UserCheck className="h-4 w-4" />
              <span>Save Profile</span>
            </button>
          </form>

          {/* Security: Change Password */}
          <form
            onSubmit={handleChangePassword}
            className="h-fit space-y-4 rounded-2xl border border-white/8 bg-[#12141C] p-6 lg:col-span-5"
          >
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-violet-300" />
              <h2 className="font-display text-base font-semibold text-white">Change Password</h2>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Current password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                New password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2 text-sm text-white outline-none focus:border-violet-500"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-xl border border-white/12 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-white hover:bg-white/[0.09]"
            >
              Update Password
            </button>
          </form>
        </div>
      )}

      {tab === 'settings' && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-2xl space-y-5 rounded-2xl border border-white/8 bg-[#12141C] p-6"
        >
          <h2 className="font-display text-base font-semibold text-white">Default AI Preferences</h2>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Default Gemini Model
            </label>
            <select
              value={defaultModel}
              onChange={(e) => setDefaultModel(e.target.value as GeminiModelId)}
              className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
            >
              <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Recommended)</option>
              <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (Fast)</option>
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Default Writing Tone
              </label>
              <select
                value={defaultTone}
                onChange={(e) => setDefaultTone(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
              >
                {WRITING_TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Default Chat Response Length
              </label>
              <select
                value={defaultLength}
                onChange={(e) =>
                  setDefaultLength(e.target.value as 'concise' | 'balanced' | 'detailed')
                }
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2.5 text-sm text-white outline-none focus:border-violet-500"
              >
                <option value="concise">Concise</option>
                <option value="balanced">Balanced</option>
                <option value="detailed">Detailed</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-3 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={emailNotifications}
              onChange={(e) => setEmailNotifications(e.target.checked)}
              className="h-4 w-4 rounded accent-violet-600"
            />
            <span>Receive workspace digest and usage notifications</span>
          </label>

          <button
            type="submit"
            className="rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-violet-500"
          >
            Save Preferences
          </button>
        </form>
      )}

      {tab === 'pricing' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-white/8 bg-[#12141C] p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-violet-300">Current Subscription</p>
                <h2 className="mt-1 font-display text-xl font-semibold capitalize text-white">
                  {user?.plan} Plan
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Paid upgrades require a connected payment provider; administrators can adjust
                  account tiers in the Admin Console.
                </p>
              </div>
              {usageData && (
                <div className="text-right">
                  <p className="font-display text-2xl font-semibold tabular-nums text-white">
                    {usageData.quota.used} / {usageData.quota.limit}
                  </p>
                  <p className="text-xs text-slate-400">AI requests used today</p>
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {[
              {
                name: 'Free',
                price: '$0',
                limit: '30 requests / day',
                features: ['AI Chat & Streaming', '16 Writing Tools', 'Starter Prompt Library', 'PDF Export'],
              },
              {
                name: 'Pro',
                price: '$19 / mo',
                limit: '250 requests / day',
                features: ['Everything in Free', 'Extended history', 'Full 12-Tool AI Hub', 'Unlimited folders'],
              },
              {
                name: 'Premium',
                price: '$49 / mo',
                limit: '1,000 requests / day',
                features: ['Everything in Pro', 'Team prompt collections', 'Admin analytics', 'Custom quota limits'],
              },
            ].map((tier) => {
              const isCurrent = user?.plan === tier.name.toLowerCase();
              return (
                <div
                  key={tier.name}
                  className={`rounded-2xl border p-6 ${
                    isCurrent ? 'border-violet-500 bg-[#161925]' : 'border-white/8 bg-[#12141C]'
                  }`}
                >
                  <p className="text-xs text-violet-300">{tier.limit}</p>
                  <h3 className="mt-1 font-display text-xl font-semibold text-white">{tier.name}</h3>
                  <p className="mt-2 font-display text-3xl font-semibold tabular-nums text-white">
                    {tier.price}
                  </p>
                  <ul className="mt-4 space-y-2 border-t border-white/8 pt-4 text-xs text-slate-300">
                    {tier.features.map((f) => (
                      <li key={f} className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-violet-400" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-5 text-xs font-medium text-slate-400">
                    {isCurrent ? 'Active tier' : 'Contact admin or connect Stripe to upgrade'}
                  </p>
                </div>
              );
            })}
          </div>

          {usageData && usageData.records.length > 0 && (
            <div className="rounded-2xl border border-white/8 bg-[#12141C] p-6">
              <h3 className="font-display text-base font-semibold text-white">Recent AI Usage Log</h3>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/8 text-slate-400">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Tool</th>
                      <th className="py-2 pr-4 font-medium">Model</th>
                      <th className="py-2 pr-4 font-medium">Status</th>
                      <th className="py-2 text-right font-medium">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {usageData.records.slice(0, 12).map((rec) => (
                      <tr key={rec.id} className="text-slate-300">
                        <td className="py-2.5 pr-4">{rec.toolName}</td>
                        <td className="py-2.5 pr-4 font-mono text-[11px]">{rec.model}</td>
                        <td className="py-2.5 pr-4 capitalize">{rec.status}</td>
                        <td className="py-2.5 text-right tabular-nums text-slate-400">
                          {new Date(rec.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
