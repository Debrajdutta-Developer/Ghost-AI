import { useEffect, useState } from 'react';
import { Menu, Moon, PanelLeftOpen, Plus } from 'lucide-react';
import { AppSidebar } from '../components/AppSidebar';
import { ChatView } from '../components/ChatView';
import { GhostMark } from '../components/GhostMark';
import { SettingsPanel } from '../components/SettingsPanel';
import { ToastViewport } from '../components/Toast';
import { WorkspaceHub } from '../components/WorkspaceHub';
import { applyTheme, resolveInitialTheme, type ThemeMode } from '../lib/theme/theme';
import { useResearchWorkspace, type WorkspaceSection } from './useResearchWorkspace';
import { AuthenticationGate, useAuthUserId } from '../components/AuthenticationGate';

const SECTION_TITLES: Partial<Record<WorkspaceSection, string>> = {
  chat: '',
  images: 'Images',
  library: 'Library',
  customize: 'Customize',
  projects: 'Projects',
  remote: 'Remote',
  explore: 'Explore',
  scheduled: 'Scheduled',
  plugins: 'Plugins',
  settings: 'Settings',
};

function GhostWorkspace() {
  const authUserId = useAuthUserId();
  const workspace = useResearchWorkspace(undefined, authUserId ?? undefined);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => resolveInitialTheme());

  useEffect(() => { applyTheme(theme); }, [theme]);

  const startPrompt = (prompt: string) => {
    // Workflow shortcuts must not append their prompt to an unrelated active chat.
    workspace.startNewChat();
    workspace.setChatDraft(prompt);
  };

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex bg-white dark:bg-[#13151A] text-slate-900 dark:text-slate-100">
      <AppSidebar
        appName={workspace.appName}
        activeSection={workspace.activeSection}
        conversations={workspace.conversations}
        activeConversationId={workspace.activeConversationId}
        desktopOpen={desktopSidebarOpen}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onCollapseDesktop={() => setDesktopSidebarOpen(false)}
        onNewChat={workspace.startNewChat}
        onSelectConversation={workspace.selectConversation}
        onDeleteConversation={workspace.deleteConversation}
        onSelectSection={workspace.setActiveSection}
        discoveryCount={0}
      />

      <div className="flex-1 min-w-0 h-full flex flex-col bg-white dark:bg-[#111111]">
        <header className="ghost-topbar h-14 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-3 border-0 bg-white dark:bg-[#111111]">
          <div className="flex items-center gap-2 min-w-0">
            <button type="button" onClick={() => setMobileSidebarOpen(true)} aria-label="Open navigation menu" className="min-h-10 min-w-10 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-[#242424] cursor-pointer shrink-0">
              <Menu className="w-5 h-5" aria-hidden="true"/>
            </button>
            {!desktopSidebarOpen && (
              <button type="button" onClick={() => setDesktopSidebarOpen(true)} aria-label="Expand sidebar" className="hidden lg:inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-[#242424]">
                <PanelLeftOpen className="w-[18px] h-[18px]" aria-hidden="true"/>
              </button>
            )}
            <button type="button" onClick={workspace.startNewChat} aria-label="Start a new chat" className={`inline-flex items-center gap-2 min-h-9 rounded-lg cursor-pointer shrink-0 ${desktopSidebarOpen ? 'hidden lg:inline-flex' : 'inline-flex'}`}>
              <GhostMark className="w-5 h-5"/><span className="text-sm font-semibold">{workspace.appName}</span>
            </button>
            {SECTION_TITLES[workspace.activeSection] && <span className="text-sm font-medium text-slate-600 dark:text-slate-300 truncate">{SECTION_TITLES[workspace.activeSection]}</span>}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {workspace.activeSection === 'chat' && workspace.activeConversation && (
              <button type="button" onClick={workspace.startNewChat} aria-label="Start new chat" className="lg:hidden min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-[#242424]"><Plus size={18}/></button>
            )}
            <button type="button" onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme" className="min-h-9 min-w-9 inline-flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-[#242424]">
              <Moon className="w-[18px] h-[18px]" aria-hidden="true"/>
            </button>
          </div>
        </header>

        <main className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white dark:bg-[#111111]">
          {workspace.activeSection === 'chat' ? (
            <ChatView
              conversation={workspace.activeConversation}
              draft={workspace.chatDraft}
              onDraftChange={workspace.setChatDraft}
              isGenerating={workspace.chatGenerating}
              localModelProgress={workspace.localModelProgress}
              onSendMessage={workspace.sendChatMessage}
              onStopGeneration={workspace.stopChatGeneration}
              onRegenerateMessage={workspace.regenerateChatMessage}
            />
          ) : workspace.activeSection === 'settings' ? (
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6">
              <SettingsPanel theme={theme} onThemeChange={setTheme} aiProvider={workspace.aiProvider} minReplicationsForDiscovery={workspace.minReplicationsForDiscovery}/>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-8">
              <WorkspaceHub
                section={workspace.activeSection}
                onStartPrompt={startPrompt}
                onOpenSettings={() => workspace.setActiveSection('settings')}
                theme={theme}
                onThemeChange={setTheme}
              />
            </div>
          )}
        </main>
      </div>
      <ToastViewport/>
    </div>
  );
}

export default function App() {
  return <AuthenticationGate><GhostWorkspace/></AuthenticationGate>;
}
