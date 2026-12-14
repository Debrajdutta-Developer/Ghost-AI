import { CalendarClock, Cloud, Compass, FileText, Image, Plug, SlidersHorizontal, Sparkles, FolderKanban, ArrowUpRight } from 'lucide-react';
import type { WorkspaceSection } from '../app/useResearchWorkspace';
import type { ThemeMode } from '../lib/theme/theme';

interface WorkspaceHubProps {
  section: WorkspaceSection;
  onStartPrompt: (prompt: string) => void;
  onOpenSettings: () => void;
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
}

const META: Partial<Record<WorkspaceSection, { title: string; description: string }>> = {
  images: { title: 'Images', description: 'Create and work with images from a dedicated image workspace.' },
  library: { title: 'Library', description: 'Your saved files, references, and source material.' },
  customize: { title: 'Customize GHOST AI', description: 'Adjust the appearance and workspace experience.' },
  projects: { title: 'Projects', description: 'Organize longer work around the instructions you give GHOST AI.' },
  remote: { title: 'Remote', description: 'Connect and manage remote cloud environments.' },
  explore: { title: 'Explore', description: 'Discover workflows you can start directly from a prompt.' },
  scheduled: { title: 'Scheduled tasks', description: 'Recurring and scheduled work managed by GHOST AI.' },
  plugins: { title: 'Plugins', description: 'Connect external services and extend GHOST AI.' },
};

const EXPLORE_PROMPTS = [
  { title: 'Research a topic', prompt: 'Research this topic thoroughly. Separate established facts, uncertain claims, and open questions: ' },
  { title: 'Analyze a document', prompt: 'Analyze the attached document. Summarize its key claims, evidence, limitations, and unanswered questions.' },
  { title: 'Build a project plan', prompt: 'Help me plan a project from the goal I provide. Ask only essential clarifying questions, then create a practical plan: ' },
  { title: 'Explain a concept', prompt: 'Teach me this concept step by step, with examples and a short knowledge check: ' },
  { title: 'Write or code', prompt: 'Help me design and implement the following. Explain assumptions and test the result: ' },
  { title: 'Defensive security', prompt: 'Help me assess and improve the security of an authorized system. Keep the work defensive and explain verification steps: ' },
];

export function WorkspaceHub({ section, onStartPrompt, onOpenSettings, theme, onThemeChange }: WorkspaceHubProps) {
  const meta = META[section] ?? { title: 'Workspace', description: 'Choose a workflow to continue.' };
  const notConnected = section === 'images' || section === 'library' || section === 'remote' || section === 'scheduled' || section === 'plugins';

  return (
    <div className="max-w-4xl mx-auto w-full space-y-7">
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 text-sm">
          <Sparkles size={16}/> GHOST AI workspace
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-slate-950 dark:text-white">{meta.title}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{meta.description}</p>
      </div>

      {section === 'explore' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {EXPLORE_PROMPTS.map((item) => (
            <button key={item.title} onClick={() => onStartPrompt(item.prompt)} className="text-left p-4 rounded-2xl border border-slate-200 dark:border-[#333] hover:bg-slate-50 dark:hover:bg-[#1d1d1d] transition-colors">
              <div className="font-medium text-sm text-slate-900 dark:text-slate-100">{item.title}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">Start in chat <ArrowUpRight size={13} className="inline"/></div>
            </button>
          ))}
        </div>
      )}

      {section === 'customize' && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-4">
          <div className="flex items-center gap-2 font-medium"><SlidersHorizontal size={18}/> Appearance</div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => onThemeChange('light')} aria-pressed={theme === 'light'} className={`px-4 py-2 rounded-xl text-sm border ${theme === 'light' ? 'bg-slate-900 text-white dark:bg-white dark:text-black' : 'border-slate-300 dark:border-slate-700'}`}>Light</button>
            <button onClick={() => onThemeChange('dark')} aria-pressed={theme === 'dark'} className={`px-4 py-2 rounded-xl text-sm border ${theme === 'dark' ? 'bg-slate-900 text-white dark:bg-white dark:text-black' : 'border-slate-300 dark:border-slate-700'}`}>Dark</button>
          </div>
          <button onClick={onOpenSettings} className="text-sm text-blue-600 dark:text-blue-400 hover:underline">More settings</button>
        </section>
      )}

      {section === 'projects' && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
          <div className="flex items-center gap-2 font-medium"><FolderKanban size={18}/> Prompt-driven projects</div>
          <p className="text-sm text-slate-600 dark:text-slate-400">The old fixed Research, Hypotheses, Experiments, Evidence, and Verification screens are no longer shown in navigation. The intended workflow is to describe the work in chat and let the backend determine which research steps and records are needed. Automatic project creation and persistence still need to be implemented in the backend.</p>
          <button onClick={() => onStartPrompt('I want to start a project. Help me define its goal, scope, milestones, and the research or experiments needed: ')} className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-black text-sm">Start a project in chat</button>
        </section>
      )}

      {section === 'images' && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
          <Image size={22}/><p className="text-sm text-slate-600 dark:text-slate-400">Image analysis through chat attachments is available. Image generation and a dedicated image library are not connected to a provider yet.</p>
          <button onClick={() => onStartPrompt('I want to work with an image. I will attach it in the next message.')} className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-black text-sm">Open image chat</button>
        </section>
      )}

      {section === 'library' && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
          <FileText size={22}/><p className="text-sm text-slate-600 dark:text-slate-400">You can attach files to a chat for analysis. A persistent cross-chat Library screen and saved-file management are not connected yet.</p>
          <button onClick={() => onStartPrompt('I want to analyze a file. I will attach it in the next message.')} className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-black text-sm">Analyze a file</button>
        </section>
      )}

      {section === 'remote' && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
          <Cloud size={22}/><p className="text-sm text-slate-600 dark:text-slate-400">Remote provider connections are managed in Settings. A full remote environment browser and execution console are not available in this workspace yet.</p>
          <button onClick={onOpenSettings} className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-black text-sm">Open connections</button>
        </section>
      )}

      {section === 'scheduled' && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
          <CalendarClock size={22}/><p className="text-sm text-slate-600 dark:text-slate-400">The scheduled-task interface is reserved here. A scheduler backend is not connected, so no recurring task is being created or run yet.</p>
          <button onClick={() => onStartPrompt('Help me design a scheduled task. Do not claim it is scheduled until a scheduler is connected.')} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm">Discuss a scheduled workflow</button>
        </section>
      )}

      {section === 'plugins' && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
          <Plug size={22}/><p className="text-sm text-slate-600 dark:text-slate-400">The plugin directory and connected-plugin execution layer are not yet wired into this app. Existing provider connections remain available in Settings.</p>
          <button onClick={onOpenSettings} className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-black text-sm">Open provider settings</button>
        </section>
      )}

      {notConnected && <p className="text-xs text-slate-500 dark:text-slate-500">This screen is a navigation destination, not a claim that the underlying service is already active.</p>}
    </div>
  );
}
