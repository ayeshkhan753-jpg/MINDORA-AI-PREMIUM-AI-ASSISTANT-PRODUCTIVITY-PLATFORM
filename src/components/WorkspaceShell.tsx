import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileText,
  FolderKanban,
  History,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  PenTool,
  Settings,
  Shield,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import type { AppSection } from '../types.ts';

interface NavItem {
  id: AppSection;
  label: string;
  icon: typeof LayoutDashboard;
}

const PRIMARY_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'chat', label: 'AI Chat', icon: MessageSquare },
  { id: 'writing', label: 'Writing Assistant', icon: PenTool },
  { id: 'prompts', label: 'Prompt Library', icon: BookOpen },
  { id: 'studio', label: 'Content Studio', icon: FileText },
  { id: 'tools', label: 'AI Tools Hub', icon: Wrench },
];

const WORKSPACE_NAV: NavItem[] = [
  { id: 'workspace', label: 'My Workspace', icon: FolderKanban },
  { id: 'projects', label: 'Saved Projects', icon: FolderKanban },
  { id: 'history', label: 'Chat History', icon: History },
];

const ACCOUNT_NAV: NavItem[] = [
  { id: 'profile', label: 'User Profile', icon: User },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'pricing', label: 'Plans & Usage', icon: CreditCard },
  { id: 'admin', label: 'Admin Console', icon: Shield },
];

const SECTION_LABELS: Record<AppSection, string> = {
  landing: 'Home',
  dashboard: 'User Dashboard',
  chat: 'AI Chat Assistant',
  writing: 'AI Writing Assistant',
  prompts: 'Prompt Library',
  studio: 'Content Creation Studio',
  tools: 'AI Tools Hub',
  workspace: 'My Workspace',
  projects: 'Saved Projects',
  history: 'Conversation History',
  profile: 'User Profile',
  settings: 'Settings',
  pricing: 'Plans & Usage',
  admin: 'Admin Dashboard',
};

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const { user, activeSection, setActiveSection, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (section: AppSection) => {
    setActiveSection(section);
    setMobileOpen(false);
  };

  const renderGroup = (title: string, items: NavItem[]) => (
    <div className="space-y-1">
      {!collapsed && (
        <p className="px-3 pb-1 text-[11px] font-medium text-slate-500">{title}</p>
      )}
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNav(item.id)}
            title={collapsed ? item.label : undefined}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium transition-colors ${
              active
                ? 'bg-violet-600 text-white'
                : 'text-slate-300 hover:bg-white/[0.05] hover:text-white'
            } ${collapsed ? 'justify-center' : ''}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!collapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
          </button>
        );
      })}
    </div>
  );

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0E1016] p-3">
      <div className="space-y-6 overflow-y-auto">
        <div className="flex items-center justify-between px-2 py-1.5">
          {!collapsed && (
            <button
              type="button"
              onClick={() => handleNav('landing')}
              className="font-display text-base font-bold tracking-tight text-white"
            >
              Mindora AI
            </button>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-white lg:inline-flex"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {renderGroup('Create', PRIMARY_NAV)}
        {renderGroup('Organize', WORKSPACE_NAV)}
        {renderGroup('Account', ACCOUNT_NAV)}
      </div>

      <div className="space-y-1 border-t border-white/8 pt-3">
        <button
          type="button"
          onClick={() => handleNav('landing')}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.05] hover:text-white ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <Home className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Landing Page</span>}
        </button>
        <button
          type="button"
          onClick={logout}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-slate-300 hover:bg-rose-500/15 hover:text-rose-200 ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" />
          {!collapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#0B0C10] text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-white/8 transition-[width] duration-200 lg:block ${
          collapsed ? 'w-[72px]' : 'w-[248px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-white/10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-white/8 bg-[#0B0C10]/90 px-4 py-3.5 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-slate-300 hover:bg-white/[0.06] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 truncate text-xs text-slate-400">
              <span>Mindora AI</span>
              <span aria-hidden="true">/</span>
              <span className="truncate font-medium text-white">
                {SECTION_LABELS[activeSection]}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#12141C] px-3 py-1.5 text-xs transition-colors hover:border-violet-500/40"
            >
              {user?.avatarUrl ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  referrerPolicy="no-referrer"
                  className="h-5 w-5 rounded-full object-cover"
                />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-violet-600/30 text-[11px] font-semibold text-violet-200">
                  {user?.name?.slice(0, 1).toUpperCase() || 'U'}
                </span>
              )}
              <span className="hidden max-w-[140px] truncate font-medium text-white sm:inline">
                {user?.name}
              </span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
