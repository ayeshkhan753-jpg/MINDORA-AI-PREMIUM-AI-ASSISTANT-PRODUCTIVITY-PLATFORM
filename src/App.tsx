import { AuthModal } from './components/AuthModal.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { ToastContainer } from './components/ToastContainer.tsx';
import { WorkspaceShell } from './components/WorkspaceShell.tsx';
import { AdminView } from './components/views/AdminView.tsx';
import { ChatView } from './components/views/ChatView.tsx';
import { ContentStudioView } from './components/views/ContentStudioView.tsx';
import { DashboardView } from './components/views/DashboardView.tsx';
import { ProfileSettingsView } from './components/views/ProfileSettingsView.tsx';
import { PromptLibraryView } from './components/views/PromptLibraryView.tsx';
import { ToolsHubView } from './components/views/ToolsHubView.tsx';
import { WorkspaceView } from './components/views/WorkspaceView.tsx';
import { WritingView } from './components/views/WritingView.tsx';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';

function MindoraRouter() {
  const { user, activeSection } = useAuth();

  if (!user || activeSection === 'landing') {
    return <LandingPage />;
  }

  return (
    <WorkspaceShell>
      {activeSection === 'dashboard' && <DashboardView />}
      {activeSection === 'chat' && <ChatView />}
      {activeSection === 'writing' && <WritingView />}
      {activeSection === 'prompts' && <PromptLibraryView />}
      {activeSection === 'studio' && <ContentStudioView />}
      {activeSection === 'tools' && <ToolsHubView />}
      {activeSection === 'workspace' && <WorkspaceView initialTab="projects" />}
      {activeSection === 'projects' && <WorkspaceView initialTab="projects" />}
      {activeSection === 'history' && <WorkspaceView initialTab="history" />}
      {activeSection === 'profile' && <ProfileSettingsView initialTab="profile" />}
      {activeSection === 'settings' && <ProfileSettingsView initialTab="settings" />}
      {activeSection === 'pricing' && <ProfileSettingsView initialTab="pricing" />}
      {activeSection === 'admin' && <AdminView />}
    </WorkspaceShell>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MindoraRouter />
      <AuthModal />
      <ToastContainer />
    </AuthProvider>
  );
}
