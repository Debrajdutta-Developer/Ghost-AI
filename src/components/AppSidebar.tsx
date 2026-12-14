import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen, Compass, FolderKanban, Image, MessageSquare, PanelLeftClose,
  Plus, Search, Settings, SlidersHorizontal, Star, Trash2, X, Cloud,
  CalendarClock, Plug, Sparkles,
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

const NAV = [
  { id: 'images', label: 'Images', icon: Image },
  { id: 'library', label: 'Library', icon: BookOpen },
  { id: 'customize', label: 'Customize', icon: SlidersHorizontal },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'remote', label: 'Remote', icon: Cloud },
  { id: 'explore', label: 'Explore', icon: Compass },
] as const;

export function AppSidebar({
  appName, activeSection, conversations, activeConversationId,
  desktopOpen, mobileOpen, onCloseMobile, onCollapseDesktop, onNewChat,
  onSelectConversation, onDeleteConversation, onSelectSection,
}: AppSidebarProps) {
  const [query, setQuery] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('ghost-ai-pinned-chats') || '[]') as string[]; }
    catch { return []; }
  });

  useEffect(() => {
    try { localStorage.setItem('ghost-ai-pinned-chats', JSON.stringify(pinnedIds)); } catch { /* storage unavailable */ }
  }, [pinnedIds]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onCloseMobile(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen, onCloseMobile]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return conversations.filter((item) => !term || item.title.toLowerCase().includes(term));
  }, [conversations, query]);
  const pinned = filtered.filter((item) => pinnedIds.includes(item.id));
  const recent = filtered.filter((item) => !pinnedIds.includes(item.id));
  const select = (section: WorkspaceSection) => { onSelectSection(section); onCloseMobile(); };
  const rowClass = (active: boolean) => `w-full min-h-10 px-3 py-2 rounded-lg flex items-center gap-3 text-sm text-left transition-colors ${active ? 'bg-[#eeeeee] dark:bg-[#2b2b2b] text-slate-950 dark:text-white font-medium' : 'text-slate-700 dark:text-slate-300 hover:bg-[#f1f1f1] dark:hover:bg-[#242424]'}`;

  const content = (
    <div className="h-full flex flex-col bg-white dark:bg-[#171717] text-slate-900 dark:text-slate-100 border-r border-slate-200 dark:border-[#303030]">
      <div className="h-14 px-3 flex items-center justify-between shrink-0">
        <button onClick={() => { onNewChat(); onCloseMobile(); }} className="flex items-center gap-2 px-2 min-h-10 rounded-lg hover:bg-slate-100 dark:hover:bg-[#242424]" aria-label="GHOST AI home">
          <GhostMark className="w-6 h-6" />
          <span className="font-semibold text-base tracking-tight">{appName}</span>
        </button>
        <button onClick={onCollapseDesktop} className="hidden lg:inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-[#242424]" aria-label="Collapse sidebar"><PanelLeftClose size={18}/></button>
        <button onClick={onCloseMobile} className="lg:hidden h-9 w-9 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-[#242424]" aria-label="Close menu"><X size={18}/></button>
      </div>
      <div className="px-3 pb-3">
        <button onClick={() => { onNewChat(); onCloseMobile(); }} className="w-full min-h-10 px-3 rounded-lg bg-[#f4f4f4] dark:bg-[#242424] hover:bg-[#eaeaea] dark:hover:bg-[#303030] flex items-center gap-3 text-sm font-medium">
          <Plus size={18}/> New chat
        </button>
      </div>
      <nav className="px-3 space-y-1 shrink-0" aria-label="Main navigation">
        {NAV.map(({id,label,icon:Icon}) => (
          <button key={id} onClick={() => select(id)} className={rowClass(activeSection === id)} aria-current={activeSection === id ? 'page' : undefined}>
            <Icon size={18} strokeWidth={1.8}/><span>{label}</span>
          </button>
        ))}
      </nav>
      <div className="px-4 pt-5 pb-2">
        <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Pinned</div>
      </div>
      <div className="px-3 min-h-0 flex-1 overflow-y-auto">
        {pinned.length ? pinned.map((item) => (
          <div key={item.id} className="group flex items-center gap-1">
            <button onClick={() => { onSelectConversation(item.id); onCloseMobile(); }} className={`flex-1 min-w-0 ${rowClass(activeSection === 'chat' && activeConversationId === item.id)}`}>
              <Star size={15} className="shrink-0 fill-current"/><span className="truncate">{item.title}</span>
            </button>
            <button onClick={() => setPinnedIds((ids) => ids.filter((id) => id !== item.id))} className="h-8 w-8 rounded-lg opacity-60 hover:opacity-100 hover:bg-slate-100 dark:hover:bg-[#292929]" aria-label="Unpin chat"><X size={14}/></button>
          </div>
        )) : <p className="px-3 py-1 text-xs text-slate-400">Pinned chats will appear here.</p>}
        <div className="pt-4 pb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Chats</span>
        </div>
        <div className="relative mb-2">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search chats" aria-label="Search chats" className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#f4f4f4] dark:bg-[#242424] text-sm outline-none border-0"/>
        </div>
        {recent.map((item) => (
          <div key={item.id} className="group flex items-center gap-1">
            <button onClick={() => { onSelectConversation(item.id); onCloseMobile(); }} className={`flex-1 min-w-0 ${rowClass(activeSection === 'chat' && activeConversationId === item.id)}`}>
              <MessageSquare size={16} className="shrink-0 opacity-70"/><span className="truncate">{item.title}</span>
            </button>
            <button onClick={() => setPinnedIds((ids) => ids.includes(item.id) ? ids.filter((id) => id !== item.id) : [item.id, ...ids])} className="h-8 w-8 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-slate-100 dark:hover:bg-[#292929]" aria-label="Pin chat"><Star size={14}/></button>
            <button onClick={() => onDeleteConversation(item.id)} className="h-8 w-8 rounded-lg opacity-0 group-hover:opacity-100 hover:bg-slate-100 dark:hover:bg-[#292929]" aria-label="Delete chat"><Trash2 size={14}/></button>
          </div>
        ))}
        {!recent.length && !pinned.length && <p className="px-3 py-2 text-xs text-slate-400">{query ? 'No matching chats.' : 'Your chats will appear here.'}</p>}
      </div>
      <div className="shrink-0 border-t border-slate-200 dark:border-[#303030] p-3 space-y-1">
        <button onClick={() => select('scheduled')} className={rowClass(activeSection === 'scheduled')}><CalendarClock size={18}/> Scheduled</button>
        <button onClick={() => select('plugins')} className={rowClass(activeSection === 'plugins')}><Plug size={18}/> Plugins</button>
        <button onClick={() => select('settings')} className={rowClass(activeSection === 'settings')}><Settings size={18}/> Settings</button>
      </div>
    </div>
  );

  return (
    <>
      <aside aria-label="Primary sidebar" className={`hidden lg:block shrink-0 h-full overflow-hidden transition-[width] duration-200 ${desktopOpen ? 'w-[280px]' : 'w-0'}`}>
        <div className="w-[280px] h-full">{content}</div>
      </aside>
      {mobileOpen && <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="Navigation menu">
        <button className="fixed inset-0 bg-black/50" onClick={onCloseMobile} aria-label="Close navigation"/>
        <aside className="relative z-10 w-[82vw] max-w-[320px] h-full shadow-2xl">{content}</aside>
      </div>}
    </>
  );
}
