import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { apiFetch, setAuthToken } from '../lib/api.ts';
import type { AppSection, SafeUser, UserSettings } from '../types.ts';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface PendingPromptHandoff {
  title?: string;
  prompt: string;
}

export interface PendingDocumentHandoff {
  title: string;
  contentType: string;
  content: string;
}

interface AuthContextValue {
  user: SafeUser | null;
  settings: UserSettings | null;
  geminiConfigured: boolean;
  activeSection: AppSection;
  setActiveSection: (section: AppSection) => void;
  authModalOpen: boolean;
  authModalMode: 'login' | 'register' | 'forgot';
  openAuthModal: (mode?: 'login' | 'register' | 'forgot') => void;
  closeAuthModal: () => void;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  updateSessionToken: (token: string, user: SafeUser) => void;
  setUser: (user: SafeUser | null) => void;
  setSettings: (settings: UserSettings | null) => void;
  toasts: ToastMessage[];
  notify: (type: ToastMessage['type'], text: string) => void;
  dismissToast: (id: string) => void;
  pendingPrompt: PendingPromptHandoff | null;
  setPendingPrompt: (handoff: PendingPromptHandoff | null) => void;
  pendingStudioDocId: string | null;
  setPendingStudioDocId: (id: string | null) => void;
  saveContentToStudio: (doc: PendingDocumentHandoff) => Promise<void>;
  sendPromptToChat: (prompt: string, title?: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState(true);
  const [activeSection, setActiveSectionState] = useState<AppSection>('landing');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | 'forgot'>('login');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [pendingPrompt, setPendingPrompt] = useState<PendingPromptHandoff | null>(null);
  const [pendingStudioDocId, setPendingStudioDocId] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ ok: boolean; geminiConfigured: boolean }>('/api/health')
      .then((res) => setGeminiConfigured(res.geminiConfigured))
      .catch(() => undefined);
  }, []);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setActiveSection = useCallback(
    (section: AppSection) => {
      if (section !== 'landing' && section !== 'pricing' && !user) {
        setAuthModalMode('login');
        setAuthModalOpen(true);
        notify('info', 'Sign in or create a free account to access your workspace.');
        return;
      }
      setActiveSectionState(section);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [user, notify]
  );

  const openAuthModal = useCallback((mode: 'login' | 'register' | 'forgot' = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await apiFetch<{ token: string; user: SafeUser; settings: UserSettings }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        }
      );
      setAuthToken(data.token);
      setUser(data.user);
      setSettings(data.settings ?? null);
      setAuthModalOpen(false);
      setActiveSectionState('dashboard');
      notify('success', `Welcome back, ${data.user.name}.`);
    },
    [notify]
  );

  const register = useCallback(
    async (name: string, email: string, password: string) => {
      const data = await apiFetch<{ token: string; user: SafeUser; settings: UserSettings }>(
        '/api/auth/register',
        {
          method: 'POST',
          body: JSON.stringify({ name, email, password }),
        }
      );
      setAuthToken(data.token);
      setUser(data.user);
      setSettings(data.settings ?? null);
      setAuthModalOpen(false);
      setActiveSectionState('dashboard');
      notify('success', 'Account created. Your Mindora AI workspace is ready.');
    },
    [notify]
  );

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setAuthToken(null);
    setUser(null);
    setSettings(null);
    setActiveSectionState('landing');
    notify('info', 'Signed out cleanly.');
  }, [notify]);

  const refreshUser = useCallback(async () => {
    const data = await apiFetch<{ user: SafeUser; settings: UserSettings }>('/api/auth/me');
    setUser(data.user);
    setSettings(data.settings ?? null);
  }, []);

  const updateSessionToken = useCallback((token: string, nextUser: SafeUser) => {
    setAuthToken(token);
    setUser(nextUser);
  }, []);

  const saveContentToStudio = useCallback(
    async (doc: PendingDocumentHandoff) => {
      if (!user) {
        openAuthModal('login');
        return;
      }
      const res = await apiFetch<{ document: { id: string } }>('/api/documents', {
        method: 'POST',
        body: JSON.stringify(doc),
      });
      setPendingStudioDocId(res.document.id);
      setActiveSectionState('studio');
      notify('success', `Saved "${doc.title}" to Content Studio.`);
    },
    [user, openAuthModal, notify]
  );

  const sendPromptToChat = useCallback(
    (prompt: string, title?: string) => {
      if (!user) {
        openAuthModal('login');
        return;
      }
      setPendingPrompt({ prompt, title });
      setActiveSectionState('chat');
    },
    [user, openAuthModal]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        geminiConfigured,
        activeSection,
        setActiveSection,
        authModalOpen,
        authModalMode,
        openAuthModal,
        closeAuthModal,
        login,
        register,
        logout,
        refreshUser,
        updateSessionToken,
        setUser,
        setSettings,
        toasts,
        notify,
        dismissToast,
        pendingPrompt,
        setPendingPrompt,
        pendingStudioDocId,
        setPendingStudioDocId,
        saveContentToStudio,
        sendPromptToChat,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
