import { Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { ApiError, apiFetch } from '../lib/api.ts';

export function AuthModal() {
  const { authModalOpen, authModalMode, openAuthModal, closeAuthModal, login, register, notify } =
    useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [previewResetToken, setPreviewResetToken] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setResetStep('request');
    setPreviewResetToken(null);
  }, [authModalMode, authModalOpen]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (authModalMode === 'login') {
        await login(email.trim(), password);
      } else if (authModalMode === 'register') {
        await register(name.trim(), email.trim(), password);
      } else if (authModalMode === 'forgot') {
        if (resetStep === 'request') {
          const res = await apiFetch<{ message: string; previewResetToken?: string }>(
            '/api/auth/forgot-password',
            {
              method: 'POST',
              body: JSON.stringify({ email: email.trim() }),
            }
          );
          if (res.previewResetToken) {
            setPreviewResetToken(res.previewResetToken);
            setResetToken(res.previewResetToken);
          }
          setResetStep('confirm');
          notify('info', res.message);
        } else {
          const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({ token: resetToken.trim(), newPassword: password }),
          });
          notify('success', res.message);
          openAuthModal('login');
        }
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#12141C] p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={closeAuthModal}
          aria-label="Close authentication modal"
          className="absolute right-4 top-4 rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/8 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-6">
          <p className="text-xs font-medium text-violet-300">Mindora AI</p>
          <h2 id="auth-modal-title" className="mt-1 text-2xl font-semibold tracking-tight text-white">
            {authModalMode === 'login'
              ? 'Sign in to your workspace'
              : authModalMode === 'register'
                ? 'Create your Mindora account'
                : 'Reset your password'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-400">
            {authModalMode === 'login'
              ? 'Access your chats, saved prompts, and Content Studio drafts.'
              : authModalMode === 'register'
                ? 'Start with the Free plan. The first registered account becomes workspace administrator.'
                : resetStep === 'request'
                  ? 'Enter your email address to generate a password reset token.'
                  : 'Enter your reset token and choose a new password.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        {previewResetToken && authModalMode === 'forgot' && resetStep === 'confirm' && (
          <div className="mb-4 rounded-xl border border-violet-500/30 bg-violet-500/10 px-4 py-3 text-xs text-violet-200">
            <div className="flex items-center gap-2 font-medium">
              <KeyRound className="h-3.5 w-3.5" />
              <span>Local preview reset token (no SMTP configured)</span>
            </div>
            <p className="mt-1 break-all font-mono text-violet-100">{previewResetToken}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {authModalMode === 'register' && (
            <div>
              <label htmlFor="auth-name" className="mb-1.5 block text-xs font-medium text-slate-300">
                Full name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-violet-500"
              />
            </div>
          )}

          {(authModalMode !== 'forgot' || resetStep === 'request') && (
            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-slate-300">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-violet-500"
              />
            </div>
          )}

          {authModalMode === 'forgot' && resetStep === 'confirm' && (
            <div>
              <label htmlFor="auth-token" className="mb-1.5 block text-xs font-medium text-slate-300">
                Reset token
              </label>
              <input
                id="auth-token"
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                placeholder="Paste reset token"
                className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2.5 font-mono text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-violet-500"
              />
            </div>
          )}

          {(authModalMode !== 'forgot' || resetStep === 'confirm') && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
                  {authModalMode === 'forgot' ? 'New password' : 'Password'}
                </label>
                {authModalMode === 'login' && (
                  <button
                    type="button"
                    onClick={() => openAuthModal('forgot')}
                    className="text-xs text-violet-300 hover:text-violet-200"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-xl border border-white/10 bg-[#0B0C10] px-3.5 py-2.5 pr-10 text-sm text-white placeholder-slate-500 outline-none transition-colors focus:border-violet-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 hover:text-white"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? 'Please wait...'
              : authModalMode === 'login'
                ? 'Sign In'
                : authModalMode === 'register'
                  ? 'Create Account'
                  : resetStep === 'request'
                    ? 'Generate Reset Token'
                    : 'Update Password'}
          </button>
        </form>

        <div className="mt-6 border-t border-white/8 pt-4 text-center text-sm text-slate-400">
          {authModalMode === 'login' ? (
            <span>
              New to Mindora AI?{' '}
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="font-medium text-violet-300 hover:text-violet-200"
              >
                Create a free account
              </button>
            </span>
          ) : (
            <span>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="font-medium text-violet-300 hover:text-violet-200"
              >
                Sign in
              </button>
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
