import { useEffect, useState } from 'react';
import { Menu, Moon, PanelLeftOpen, Plus } from 'lucide-react';
import { AppSidebar } from '../components/AppSidebar';
import { ChatView } from '../components/ChatView';
import { CreateTaskModal } from '../components/CreateTaskModal';
import { DiscoveriesPanel } from '../components/DiscoveriesPanel';
import { EvidencePanel } from '../components/EvidencePanel';
import { ExperimentsPanel } from '../components/ExperimentsPanel';
import { GhostMark } from '../components/GhostMark';
import { HypothesesPanel } from '../components/HypothesesPanel';
import { OverviewPanel } from '../components/OverviewPanel';
import { SettingsPanel } from '../components/SettingsPanel';
import { TaskContextBar } from '../components/TaskContextBar';
import { ToastViewport } from '../components/Toast';
import { VerificationPanel } from '../components/VerificationPanel';
import { applyTheme, resolveInitialTheme, type ThemeMode } from '../lib/theme/theme';
import { useResearchWorkspace, type WorkspaceSection } from './useResearchWorkspace';
import { AuthenticationGate, useAuthUserId } from '../components/AuthenticationGate';

const SECTION_TITLES: Record<WorkspaceSection, string> = {
  chat: '',
  research: 'Research',
  hypotheses: 'Hypotheses',
  experiments: 'Experiments',
  evidence: 'Evidence',
  discoveries: 'Discoveries',
  verification: 'Verification',
  settings: 'Settings',
};

function GhostWorkspace() {
  const authUserId = useAuthUserId();
  const workspace = useResearchWorkspace(undefined, authUserId ?? undefined);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => resolveInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const needsTaskContextBar =
    workspace.activeSection === 'research' ||
    workspace.activeSection === 'hypotheses' ||
    workspace.activeSection === 'experiments' ||
    workspace.activeSection === 'evidence' ||
    workspace.activeSection === 'verification';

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
        discoveryCount={workspace.allDiscoveries.length}
      />

      <div className="flex-1 min-w-0 h-full flex flex-col bg-white dark:bg-[#111111]">
        {/* Minimal top bar */}
        <header className="ghost-topbar h-[76px] shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 border-0 bg-white dark:bg-[#111111]">
          <div className="flex items-center gap-2 min-w-0">
            {/* Mobile drawer toggle */}
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-full bg-white dark:bg-[#202020] text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#2a2a2a] transition-colors cursor-pointer shrink-0 shadow-sm"
            >
              <Menu className="w-6 h-6" aria-hidden="true" />
            </button>

            {/* Desktop expand sidebar button when collapsed */}
            {!desktopSidebarOpen && (
              <button
                type="button"
                onClick={() => setDesktopSidebarOpen(true)}
                aria-label="Expand sidebar"
                className="hidden lg:inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
              >
                <PanelLeftOpen className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
            )}

            {/* Top-left GHOST AI brand (visible on mobile and when desktop sidebar is collapsed) */}
            <button
              type="button"
              onClick={workspace.startNewChat}
              aria-label="Start a new chat"
              className={`inline-flex items-center gap-2 min-h-[44px] rounded-xl cursor-pointer shrink-0 ${
                desktopSidebarOpen ? 'hidden lg:inline-flex' : 'inline-flex'
              }`}
            >
              <GhostMark className="w-5 h-5 shrink-0" />
              <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
                {workspace.appName}
              </span>
            </button>

            {SECTION_TITLES[workspace.activeSection] && (
              <span className="text-sm font-medium text-slate-600 dark:text-slate-300 truncate pl-1">
                {SECTION_TITLES[workspace.activeSection]}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {workspace.activeSection === 'chat' && (
              <span className="ghost-plan-pill inline-flex items-center gap-2 rounded-full bg-[#eaf3ff] dark:bg-[#17283f] px-4 py-2 text-sm font-semibold text-[#3478d4] dark:text-[#8bbaff]">
                <span aria-hidden="true">✦</span> Research workspace
              </span>
            )}
            {workspace.activeSection === 'chat' && workspace.activeConversation && (
              <button
                type="button"
                onClick={workspace.startNewChat}
                aria-label="Start new chat"
                className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
              >
                <Plus className="w-5 h-5" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-full bg-white dark:bg-[#202020] text-slate-900 dark:text-white hover:bg-slate-100 dark:hover:bg-[#2a2a2a] transition-colors cursor-pointer shadow-sm"
            >
              <GhostMark className="w-6 h-6" />
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 min-h-0 flex flex-col overflow-hidden bg-white dark:bg-[#111111]">
          {workspace.activeSection === 'chat' ? (
            <ChatView
              conversation={workspace.activeConversation}
              draft={workspace.chatDraft}
              onDraftChange={workspace.setChatDraft}
              isGenerating={workspace.chatGenerating}
              onSendMessage={workspace.sendChatMessage}
              onStopGeneration={workspace.stopChatGeneration}
              onRegenerateMessage={workspace.regenerateChatMessage}
            />
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
              <div className="max-w-5xl mx-auto space-y-6">
                {needsTaskContextBar && (
                  <TaskContextBar
                    tasks={workspace.tasks}
                    selectedTaskId={workspace.selectedTask?.id ?? null}
                    searchQuery={workspace.searchQuery}
                    domainFilter={workspace.domainFilter}
                    onSearchChange={workspace.setSearchQuery}
                    onDomainFilterChange={workspace.setDomainFilter}
                    onSelectTask={workspace.selectTask}
                    onOpenNewTask={() => setNewTaskOpen(true)}
                    showFilters={workspace.activeSection === 'research'}
                  />
                )}

                {workspace.activeSection === 'settings' ? (
                  <SettingsPanel
                    theme={theme}
                    onThemeChange={setTheme}
                    aiProvider={workspace.aiProvider}
                    minReplicationsForDiscovery={workspace.minReplicationsForDiscovery}
                  />
                ) : workspace.activeSection === 'discoveries' ? (
                  <DiscoveriesPanel
                    discoveries={workspace.allDiscoveries}
                    tasks={workspace.allTasks}
                    onOpenVerification={() => workspace.setActiveSection('verification')}
                    onSelectTask={(taskId) => {
                      workspace.selectTask(taskId);
                      workspace.setActiveSection('research');
                    }}
                  />
                ) : !workspace.selectedTask ? (
                  <div className="rounded-2xl bg-white dark:bg-[#1A1D24] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
                    <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                      No Research Task Selected
                    </h1>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      Create a research task to begin structuring evidence, hypotheses, experiments,
                      and reproducible verification.
                    </p>
                    <button
                      type="button"
                      onClick={() => setNewTaskOpen(true)}
                      className="min-h-[44px] px-4 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 rounded-xl hover:bg-slate-800 dark:hover:bg-white cursor-pointer"
                    >
                      New Task
                    </button>
                  </div>
                ) : workspace.activeSection === 'research' ? (
                  <OverviewPanel
                    task={workspace.selectedTask}
                    facts={workspace.taskFacts}
                    hypotheses={workspace.taskHypotheses}
                    evidence={workspace.taskEvidence}
                    experiments={workspace.taskExperiments}
                    verifications={workspace.taskVerifications}
                    discoveries={workspace.taskDiscoveries}
                    onTransitionTask={workspace.updateTaskStatus}
                    onNavigateSection={workspace.setActiveSection}
                    aiLoading={workspace.aiLoading}
                    aiError={workspace.aiError}
                    aiResponse={workspace.aiResponse}
                    onRunAIAnalysis={workspace.runAIAnalysis}
                  />
                ) : workspace.activeSection === 'hypotheses' ? (
                  <HypothesesPanel
                    taskId={workspace.selectedTask.id}
                    hypotheses={workspace.taskHypotheses}
                    onAddHypothesis={workspace.addHypothesis}
                    onTransitionHypothesis={workspace.updateHypothesisStatus}
                  />
                ) : workspace.activeSection === 'evidence' ? (
                  <EvidencePanel
                    taskId={workspace.selectedTask.id}
                    hypotheses={workspace.taskHypotheses}
                    evidenceList={workspace.taskEvidence}
                    onAddEvidence={workspace.addEvidence}
                  />
                ) : workspace.activeSection === 'experiments' ? (
                  <ExperimentsPanel
                    taskId={workspace.selectedTask.id}
                    hypotheses={workspace.taskHypotheses}
                    experiments={workspace.taskExperiments}
                    onAddExperiment={workspace.addExperiment}
                    onTransitionExperiment={workspace.updateExperimentStatus}
                  />
                ) : (
                  <VerificationPanel
                    hypotheses={workspace.taskHypotheses}
                    verifications={workspace.taskVerifications}
                    discoveries={workspace.taskDiscoveries}
                    minReplicationsForDiscovery={workspace.minReplicationsForDiscovery}
                    onRunVerification={workspace.runVerification}
                    onPromoteDiscovery={workspace.promoteDiscovery}
                  />
                )}
              </div>
            </div>
          )}
        </main>

      </div>

      <CreateTaskModal
        open={newTaskOpen}
        onClose={() => setNewTaskOpen(false)}
        onCreateTask={workspace.addTask}
      />

      <ToastViewport />
    </div>
  );
}

export default function App() {
  return <AuthenticationGate><GhostWorkspace /></AuthenticationGate>;
}
