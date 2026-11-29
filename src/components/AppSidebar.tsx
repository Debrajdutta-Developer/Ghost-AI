import { useEffect } from 'react';
import {
  BookOpen,
  Compass,
  FileSearch,
  FlaskConical,
  Lightbulb,
  MessageSquare,
  PanelLeftClose,
  Plus,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { Conversation } from '../features/chat/chat-service';
import type { WorkspaceSection } from '../app/useResearchWorkspace';
import { GhostMark } from './GhostMark';

interface AppSidebarProps {
  appName: string;
  activeSection: WorkspaceSection;
  conversations: Conversation[];
  activeConversationId: string | null;
  desktopOpen: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onCollapseDesktop: () => void;
  onNewChat: () => void;
  onSelectConversation: (conversationId: string) => void;
  onDeleteConversation: (conversationId: string) => void;
  onSelectSection: (section: WorkspaceSection) => void;
  discoveryCount: number;
}

const WORKSPACE_NAV: ReadonlyArray<{
  id: Exclude<WorkspaceSection, 'chat' | 'settings'>;
  label: string;
  icon: typeof Compass;
}> = [
  { id: 'research', label: 'Research', icon: Compass },
  { id: 'hypotheses', label: 'Hypotheses', icon: Lightbulb },
  { id: 'experiments', label: 'Experiments', icon: FlaskConical },
  { id: 'evidence', label: 'Evidence', icon: FileSearch },
  { id: 'discoveries', label: 'Discoveries', icon: BookOpen },
  { id: 'verification', label: 'Verification', icon: ShieldCheck },
];

export function AppSidebar({
  appName,
  activeSection,
  conversations,
  activeConversationId,
  desktopOpen,
  mobileOpen,
  onCloseMobile,
  onCollapseDesktop,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  onSelectSection,
  discoveryCount,
}: AppSidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileOpen, onCloseMobile]);

  const handleNavClick = (section: WorkspaceSection) => {
    onSelectSection(section);
    onCloseMobile();
  };

  const handleNewChatClick = () => {
    onNewChat();
    onCloseMobile();
  };

  const handleSelectConvClick = (id: string) => {
    onSelectConversation(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#F1F3F6] dark:bg-[#1A1D24] text-slate-900 dark:text-slate-100 border-r border-slate-200/80 dark:border-slate-800/90 select-none">
      {/* Top sidebar row */}
      <div className="h-14 px-3.5 flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={handleNewChatClick}
          className="inline-flex items-center gap-2.5 min-h-[40px] px-1 rounded-xl text-left cursor-pointer"
        >
          <GhostMark className="w-6 h-6 shrink-0" />
          <span className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
            {appName}
          </span>
        </button>

        {/* Desktop collapse button */}
        <button
          type="button"
          onClick={onCollapseDesktop}
          aria-label="Collapse sidebar"
          className="hidden lg:inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          <PanelLeftClose className="w-[18px] h-[18px]" aria-hidden="true" />
        </button>

        {/* Mobile close button */}
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation drawer"
          className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Primary New Chat button */}
      <div className="px-3 pb-3 shrink-0">
        <button
          type="button"
          onClick={handleNewChatClick}
          className="w-full min-h-[44px] px-3.5 rounded-2xl bg-white dark:bg-[#232834] hover:bg-slate-50 dark:hover:bg-[#2A303E] border border-slate-200/90 dark:border-slate-700/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" aria-hidden="true" />
          <span className="truncate">New Chat</span>
        </button>
      </div>

      {/* Scrollable middle: Recent Conversations + Research Workspace */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 space-y-5 pb-4">
        {/* Recent Conversations */}
        <section aria-label="Recent conversations">
          <h2 className="px-2.5 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Recent Conversations
          </h2>

          {conversations.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-slate-500 dark:text-slate-400">
              No recent conversations yet.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {conversations.map((conv) => {
                const isActive =
                  activeSection === 'chat' && activeConversationId === conv.id;
                return (
                  <li key={conv.id} className="group relative flex items-center">
                    <button
                      type="button"
                      onClick={() => handleSelectConvClick(conv.id)}
                      aria-current={isActive ? 'page' : undefined}
                      className={`flex-1 min-w-0 min-h-[42px] pl-2.5 pr-9 py-2 rounded-xl flex items-center gap-2.5 text-left text-sm transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-50/90 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <MessageSquare className="w-4 h-4 shrink-0 opacity-70" aria-hidden="true" />
                      <span className="truncate">{conv.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConversation(conv.id);
                      }}
                      aria-label={`Delete conversation "${conv.title}"`}
                      className="absolute right-1 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-200/80 dark:hover:bg-slate-700/80 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Research Platform Modules */}
        <nav aria-label="Research platform navigation">
          <h2 className="px-2.5 pb-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
            Research Platform
          </h2>
          <ul className="space-y-0.5">
            {WORKSPACE_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full min-h-[42px] px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-sm transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-blue-50/90 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0 opacity-80" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {item.id === 'discoveries' && discoveryCount > 0 && (
                      <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {discoveryCount}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>

      {/* Bottom Settings link */}
      <div className="p-3 border-t border-slate-200/80 dark:border-slate-800/90 shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={() => handleNavClick('settings')}
          aria-current={activeSection === 'settings' ? 'page' : undefined}
          className={`w-full min-h-[44px] px-2.5 py-2 rounded-xl flex items-center gap-2.5 text-sm transition-colors cursor-pointer ${
            activeSection === 'settings'
              ? 'bg-blue-50/90 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 font-medium'
              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800/70'
          }`}
        >
          <Settings className="w-4 h-4 shrink-0 opacity-80" aria-hidden="true" />
          <span>Settings</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      <aside
        aria-label="Primary sidebar"
        className={`hidden lg:block shrink-0 h-full overflow-hidden transition-[width] duration-200 ease-out ${
          desktopOpen ? 'w-[268px]' : 'w-0'
        }`}
      >
        <div className="w-[268px] h-full">{sidebarContent}</div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[284px] max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}
