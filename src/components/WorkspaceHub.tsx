import { useEffect, useState } from 'react';
import { CalendarClock, Cloud, Compass, FileText, Image, Plug, SlidersHorizontal, Sparkles, FolderKanban, ArrowUpRight } from 'lucide-react';
import type { WorkspaceSection } from '../app/useResearchWorkspace';
import type { ThemeMode } from '../lib/theme/theme';
import { PLUGIN_CATALOG } from '../lib/plugins/catalog';
import { getNeonBearerToken } from '../cloud-mesh/client/neon-auth-client';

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

const DEFAULT_PLUGIN_MANIFEST = JSON.stringify({
  manifestVersion: 1,
  runtime: 'mcp',
  name: 'sample-utility',
  description: 'A safe starter plugin draft for a small utility capability.',
  version: '1.0.0',
  tools: [{
    name: 'run-utility',
    description: 'Run a bounded utility operation with validated input.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { value: { type: 'string', description: 'Input value.' } }, required: ['value'] },
  }],
}, null, 2);

export function WorkspaceHub({ section, onStartPrompt, onOpenSettings, theme, onThemeChange }: WorkspaceHubProps) {
  const [manifestText, setManifestText] = useState(DEFAULT_PLUGIN_MANIFEST);
  const [pluginDrafts, setPluginDrafts] = useState<Array<{ id: string; name: string; manifest: { version: string; tools: unknown[] } }>>([]);
  const [pluginError, setPluginError] = useState('');
  const [pluginSaving, setPluginSaving] = useState(false);
  const [libraryFiles, setLibraryFiles] = useState<Array<{ id: string; filename: string; mimeType: string; sizeBytes: number; createdAt: string }>>([]);
  const [mediaLibraryFiles, setMediaLibraryFiles] = useState<Array<{ id: string; jobId: string; mediaType: string; filename: string; mimeType: string; sizeBytes: number; downloadUrl: string; createdAt: string }>>([]);
  const [libraryError, setLibraryError] = useState('');
  const [libraryBusy, setLibraryBusy] = useState(false);
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageConfigured, setImageConfigured] = useState(false);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState('');
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [scheduledTasks, setScheduledTasks] = useState<Array<{ id: string; prompt: string; intervalSeconds: number | null; nextRunAt: string; status: string; lastRunAt: string | null }>>([]);
  const [schedulePrompt, setSchedulePrompt] = useState('');
  const [scheduleAt, setScheduleAt] = useState('');
  const [scheduleInterval, setScheduleInterval] = useState('0');
  const [scheduleError, setScheduleError] = useState('');
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [scheduleHistory, setScheduleHistory] = useState<Array<{ id: string; taskId: string; status: string; result: unknown; errorCode: string | null; startedAt: string }>>([]);
  const [historyTaskId, setHistoryTaskId] = useState('');

  const loadImageStatus = async () => {
    const token = await getNeonBearerToken();
    const response = await fetch('/api/images/status', { headers: { 'x-ghost-session': token } });
    if (!response.ok) throw new Error('Unable to check image provider status.');
    const payload = await response.json() as { configured?: boolean };
    setImageConfigured(Boolean(payload.configured));
  };

  const loadPluginDrafts = async () => {
    const token = await getNeonBearerToken();
    const response = await fetch('/api/plugins/drafts', { headers: { 'x-ghost-session': token } });
    if (!response.ok) throw new Error(response.status === 503 ? 'Plugin storage is not available. Apply workspace migrations 011 and 014 first.' : 'Unable to load plugin drafts.');
    const payload = await response.json() as { drafts?: typeof pluginDrafts };
    setPluginDrafts(payload.drafts ?? []);
  };

  useEffect(() => {
    if (section === 'plugins') {
      void loadPluginDrafts().catch((error: unknown) => setPluginError(error instanceof Error ? error.message : 'Unable to load plugin drafts.'));
    }
    if (section === 'scheduled') {
      void loadScheduledTasks().catch((error: unknown) => setScheduleError(error instanceof Error ? error.message : 'Unable to load scheduled tasks.'));
    }
    if (section === 'library') {
      void loadLibraryFiles().catch((error: unknown) => setLibraryError(error instanceof Error ? error.message : 'Unable to load Library files.'));
    }
    if (section === 'images') {
      void loadImageStatus().catch((error: unknown) => setImageError(error instanceof Error ? error.message : 'Unable to check image provider.'));
    }
  }, [section]);

  const loadScheduledTasks = async () => {
    const token = await getNeonBearerToken();
    const response = await fetch('/api/scheduled', { headers: { 'x-ghost-session': token } });
    if (!response.ok) throw new Error(response.status === 503 ? 'Scheduler database migration 013 is not applied yet.' : 'Unable to load scheduled tasks.');
    const payload = await response.json() as { tasks?: typeof scheduledTasks };
    setScheduledTasks(payload.tasks ?? []);
  };

  const createScheduledTask = async () => {
    if (!schedulePrompt.trim() || !scheduleAt || scheduleBusy) return;
    setScheduleBusy(true);
    setScheduleError('');
    try {
      const token = await getNeonBearerToken();
      const response = await fetch('/api/scheduled', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ghost-session': token },
        body: JSON.stringify({ prompt: schedulePrompt.trim(), runAt: new Date(scheduleAt).toISOString(), intervalSeconds: Number(scheduleInterval) }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error === 'invalid_schedule' ? 'Choose a time at least one minute in the future (within one year).' : payload.error ?? 'Unable to create schedule.');
      setSchedulePrompt('');
      await loadScheduledTasks();
    } catch (error) {
      setScheduleError(error instanceof Error ? error.message : 'Unable to create schedule.');
    } finally {
      setScheduleBusy(false);
    }
  };

  const cancelScheduledTask = async (id: string) => {
    try {
      const token = await getNeonBearerToken();
      const response = await fetch('/api/scheduled/' + id, { method: 'DELETE', headers: { 'x-ghost-session': token } });
      if (!response.ok) throw new Error('Unable to cancel this schedule.');
      await loadScheduledTasks();
    } catch (error) {
      setScheduleError(error instanceof Error ? error.message : 'Unable to cancel schedule.');
    }
  };

  const loadScheduleHistory = async (id: string) => {
    try {
      const token = await getNeonBearerToken();
      const response = await fetch('/api/scheduled/' + id + '/history', { headers: { 'x-ghost-session': token } });
      if (!response.ok) throw new Error('Unable to load execution history.');
      const payload = await response.json() as { runs?: typeof scheduleHistory };
      setScheduleHistory(payload.runs ?? []);
      setHistoryTaskId(id);
    } catch (error) {
      setScheduleError(error instanceof Error ? error.message : 'Unable to load execution history.');
    }
  };

  const loadLibraryFiles = async () => {
    const token = await getNeonBearerToken();
    const response = await fetch('/api/library', { headers: { 'x-ghost-session': token } });
    if (!response.ok) throw new Error(response.status === 503 ? 'Library storage is unavailable. Apply database migration 012 first.' : 'Unable to load Library files.');
    const payload = await response.json() as { files?: typeof libraryFiles };
    setLibraryFiles(payload.files ?? []);
    const mediaResponse = await fetch('/api/media/library', { headers: { 'x-ghost-session': token } });
    if (mediaResponse.ok) {
      const mediaPayload = await mediaResponse.json() as { items?: typeof mediaLibraryFiles };
      setMediaLibraryFiles(mediaPayload.items ?? []);
    } else {
      setMediaLibraryFiles([]);
    }
  };

  const uploadLibraryFile = async (file?: File) => {
    if (!file) return;
    if (file.size < 1 || file.size > 5 * 1024 * 1024) {
      setLibraryError('Each file must be between 1 byte and 5 MB.');
      return;
    }
    setLibraryBusy(true);
    setLibraryError('');
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let offset = 0; offset < bytes.length; offset += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + 0x8000, bytes.length)));
      }
      const token = await getNeonBearerToken();
      const response = await fetch('/api/library', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ghost-session': token },
        body: JSON.stringify({ filename: file.name, mimeType: file.type, dataBase64: btoa(binary) }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? 'Unable to save this file.');
      await loadLibraryFiles();
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Unable to save this file.');
    } finally {
      setLibraryBusy(false);
    }
  };

  const generateImage = async () => {
    if (!imagePrompt.trim() || imageBusy) return;
    setImageBusy(true);
    setImageError('');
    try {
      const token = await getNeonBearerToken();
      const response = await fetch('/api/images/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ghost-session': token },
        body: JSON.stringify({ prompt: imagePrompt.trim(), steps: 4 }),
      });
      const payload = await response.json() as { error?: string; file?: { id: string; filename: string } };
      if (!response.ok || !payload.file) throw new Error(payload.error === 'image_generation_not_configured' ? 'Image generation is not configured on the server yet.' : 'Image generation failed. Check provider configuration and quota.');
      const imageResponse = await fetch('/api/library/' + payload.file.id + '/content', { headers: { 'x-ghost-session': token } });
      if (!imageResponse.ok) throw new Error('The generated image was saved, but preview loading failed. Open Library to download it.');
      const blob = await imageResponse.blob();
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
      setImagePreviewUrl(URL.createObjectURL(blob));
    } catch (error) {
      setImageError(error instanceof Error ? error.message : 'Image generation failed.');
    } finally {
      setImageBusy(false);
    }
  };

  const downloadLibraryFile = async (id: string, filename: string) => {
    try {
      const token = await getNeonBearerToken();
      const response = await fetch('/api/library/' + id + '/content', { headers: { 'x-ghost-session': token } });
      if (!response.ok) throw new Error('Unable to download this file.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Unable to download this file.');
    }
  };

  const deleteLibraryFile = async (id: string) => {
    try {
      const token = await getNeonBearerToken();
      const response = await fetch('/api/library/' + id, { method: 'DELETE', headers: { 'x-ghost-session': token } });
      if (!response.ok) throw new Error('Unable to delete this file.');
      await loadLibraryFiles();
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : 'Unable to delete this file.');
    }
  };

  const downloadPluginScaffold = async (id: string, name: string) => {
    try {
      const token = await getNeonBearerToken();
      const response = await fetch('/api/plugins/drafts/' + id + '/scaffold', { headers: { 'x-ghost-session': token } });
      if (!response.ok) throw new Error('Unable to load plugin scaffold.');
      const payload = await response.json();
      const blob = new Blob([JSON.stringify(payload.scaffold, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = name + '-plugin-scaffold.json';
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setPluginError(error instanceof Error ? error.message : 'Unable to download plugin scaffold.');
    }
  };

  const savePluginDraft = async () => {
    setPluginSaving(true);
    setPluginError('');
    try {
      const manifest = JSON.parse(manifestText) as unknown;
      const token = await getNeonBearerToken();
      const response = await fetch('/api/plugins/drafts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-ghost-session': token },
        body: JSON.stringify({ manifest }),
      });
      const payload = await response.json() as { error?: string };
      if (!response.ok) throw new Error(payload.error ?? 'Unable to save plugin draft.');
      await loadPluginDrafts();
    } catch (error) {
      setPluginError(error instanceof Error ? error.message : 'Invalid plugin manifest.');
    } finally {
      setPluginSaving(false);
    }
  };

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
        <div className="max-w-3xl space-y-5">
          <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
            <h2 className="font-medium text-sm">Generate an image</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Uses Cloudflare Workers AI FLUX.1 Schnell. Generated images are automatically saved to your persistent Library.</p>
            <textarea value={imagePrompt} onChange={(event) => setImagePrompt(event.target.value)} rows={4} maxLength={2048} placeholder="Describe the image you want to create…" className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3 text-sm"/>
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={() => void generateImage()} disabled={!imageConfigured || imageBusy || !imagePrompt.trim()} className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-black text-sm disabled:opacity-50">{imageBusy ? 'Generating…' : 'Generate image'}</button>
              <span className="text-xs text-slate-500 dark:text-slate-400">{imageConfigured ? 'Provider connected' : 'Provider not configured'}</span>
            </div>
            {imageError && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{imageError}</p>}
          </section>
          {imagePreviewUrl && <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-3"><img src={imagePreviewUrl} alt="Generated image" className="w-full h-auto rounded-xl"/><p className="text-xs text-slate-500 mt-2">Saved in Library.</p></section>}
          {!imageConfigured && <p className="text-xs text-slate-500 dark:text-slate-400">To enable generation, configure GHOST_IMAGE_CLOUDFLARE_ACCOUNT_ID and GHOST_IMAGE_CLOUDFLARE_API_TOKEN in the server environment, then deploy.</p>}
        </div>
      )}

      {section === 'library' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
            <h2 className="font-medium text-sm">Persistent Library</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Files are stored in your account-scoped Neon Library. Limit: 5 MB per file, 100 files, and 50 MB total per account. Supported: PDF, text, Markdown, CSV, JSON, PNG, JPEG, WebP.</p>
            <input type="file" accept=".pdf,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp,application/pdf,text/plain,text/markdown,text/csv,application/json,image/png,image/jpeg,image/webp" disabled={libraryBusy} onChange={(event) => { void uploadLibraryFile(event.target.files?.[0]); event.currentTarget.value = ''; }} className="block w-full text-sm"/>
            {libraryBusy && <p className="text-xs text-slate-500">Uploading…</p>}
            {libraryError && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{libraryError}</p>}
          </section>
          <section className="space-y-3">
            <h2 className="font-medium text-sm">Generated media ({mediaLibraryFiles.length})</h2>
            {mediaLibraryFiles.length === 0 ? <p className="text-xs text-slate-500 dark:text-slate-400">No generated media saved yet.</p> : mediaLibraryFiles.map((item) => (
              <article key={item.id} className="rounded-xl border border-slate-200 dark:border-[#333] p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">{item.filename}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">{item.mediaType} · {item.mimeType} · {(item.sizeBytes / 1024).toFixed(1)} KB</div>
                  </div>
                  <a href={item.downloadUrl} download={item.filename} className="text-xs text-blue-600 dark:text-blue-400 hover:underline">Download</a>
                </div>
                {item.mimeType.startsWith('image/') && <img src={item.downloadUrl} alt={item.filename} className="max-h-80 w-auto rounded-lg" />}
                {item.mimeType.startsWith('video/') && <video src={item.downloadUrl} controls preload="metadata" className="w-full max-h-80 rounded-lg" />}
                {item.mimeType.startsWith('audio/') && <audio src={item.downloadUrl} controls preload="metadata" className="w-full" />}
              </article>
            ))}
          </section>
          <section className="space-y-3">
            <h2 className="font-medium text-sm">Saved files ({libraryFiles.length})</h2>
            {libraryFiles.length === 0 ? <p className="text-xs text-slate-500 dark:text-slate-400">Your Library is empty.</p> : libraryFiles.map((file) => (
              <article key={file.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-[#333] p-3">
                <div className="min-w-0">
                  <div className="font-medium text-sm truncate">{file.filename}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{file.mimeType} · {(file.sizeBytes / 1024).toFixed(1)} KB</div>
                </div>
                <div className="flex gap-3 text-xs">
                  <button onClick={() => void downloadLibraryFile(file.id, file.filename)} className="text-blue-600 dark:text-blue-400 hover:underline">Download</button>
                  <button onClick={() => void deleteLibraryFile(file.id)} className="text-red-600 dark:text-red-400 hover:underline">Delete</button>
                </div>
              </article>
            ))}
          </section>
        </div>
      )}

      {section === 'remote' && (
        <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
          <Cloud size={22}/><p className="text-sm text-slate-600 dark:text-slate-400">Remote provider connections are managed in Settings. A full remote environment browser and execution console are not available in this workspace yet.</p>
          <button onClick={onOpenSettings} className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-black text-sm">Open connections</button>
        </section>
      )}

      {section === 'scheduled' && (
        <div className="max-w-3xl space-y-5">
          <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
            <h2 className="font-medium text-sm">Create a scheduled task</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">GHOST AI will run this prompt at the selected time. Supported recurrence: once, hourly, daily, or weekly. Scheduled runs use the configured AI provider; source retrieval and semantic evidence verification are not yet included.</p>
            <textarea value={schedulePrompt} onChange={(event) => setSchedulePrompt(event.target.value)} maxLength={2000} rows={4} placeholder="What should GHOST AI do when this runs?" className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3 text-sm"/>
            <label className="block text-xs text-slate-500 dark:text-slate-400">First run time (your device's local time)</label>
            <input type="datetime-local" value={scheduleAt} onChange={(event) => setScheduleAt(event.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3 text-sm"/>
            <label className="block text-xs text-slate-500 dark:text-slate-400">Repeat</label>
            <select value={scheduleInterval} onChange={(event) => setScheduleInterval(event.target.value)} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3 text-sm">
              <option value="0">Only once</option><option value="3600">Every hour</option><option value="86400">Every day</option><option value="604800">Every week</option>
            </select>
            <button onClick={() => void createScheduledTask()} disabled={scheduleBusy || !schedulePrompt.trim() || !scheduleAt} className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-black text-sm disabled:opacity-50">{scheduleBusy ? 'Saving…' : 'Schedule task'}</button>
            {scheduleError && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{scheduleError}</p>}
          </section>
          <section className="space-y-3">
            <h2 className="font-medium text-sm">Your schedules ({scheduledTasks.length})</h2>
            {scheduledTasks.length === 0 ? <p className="text-xs text-slate-500 dark:text-slate-400">No scheduled tasks yet.</p> : scheduledTasks.map((task) => (
              <article key={task.id} className="rounded-xl border border-slate-200 dark:border-[#333] p-3 space-y-2">
                <div className="flex items-start justify-between gap-3"><p className="text-sm font-medium whitespace-pre-wrap">{task.prompt}</p><span className="text-[10px] uppercase text-slate-500">{task.status}</span></div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Next run: {new Date(task.nextRunAt).toLocaleString()} · {task.intervalSeconds ? ({3600:'Hourly',86400:'Daily',604800:'Weekly'} as Record<number,string>)[task.intervalSeconds] : 'Once'}</p>
                <div className="flex gap-4 text-xs"><button onClick={() => void loadScheduleHistory(task.id)} className="text-blue-600 dark:text-blue-400 hover:underline">Run history</button>{['scheduled','failed'].includes(task.status) && <button onClick={() => void cancelScheduledTask(task.id)} className="text-red-600 dark:text-red-400 hover:underline">Cancel</button>}</div>
              </article>
            ))}
          </section>
          {historyTaskId && <section className="rounded-xl border border-slate-200 dark:border-[#333] p-4 space-y-2"><h2 className="font-medium text-sm">Execution history</h2>{scheduleHistory.length === 0 ? <p className="text-xs text-slate-500">No executions recorded yet.</p> : scheduleHistory.map((run) => <article key={run.id} className="border-t border-slate-200 dark:border-[#333] pt-2"><p className="text-xs">{run.status} · {new Date(run.startedAt).toLocaleString()}</p>{run.errorCode && <p className="text-xs text-red-500">{run.errorCode}</p>}<pre className="text-xs whitespace-pre-wrap overflow-auto max-h-48">{typeof run.result === 'string' ? run.result : JSON.stringify(run.result, null, 2)}</pre></article>)}</section>}
          <p className="text-xs text-slate-500 dark:text-slate-400">The queue is durable, but automatic dispatch requires GHOST_SCHEDULER_DISPATCH_SECRET on Render and the scheduled GitHub Actions workflow enabled after merge.</p>
        </div>
      )}

      {section === 'plugins' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
            <div className="flex items-center gap-2 font-medium"><Plug size={19}/> Plugin directory</div>
            <p className="text-sm text-slate-600 dark:text-slate-400">Review open-source candidates or ask GHOST AI to design a plugin. GHOST AI generates an MCP starter project, saves it in Neon, and lets you download the source bundle. Generated handlers remain disabled TODOs until reviewed.</p>
            <button onClick={() => onStartPrompt('Create a GHOST AI plugin. Ask what problem it should solve, then produce a versioned MCP manifest with least-privilege tools, strict input schemas, tests, license review, and a separate isolated starter project. Return the manifest as valid JSON. Do not install or execute it.')} className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-black text-sm">Design a plugin with GHOST AI</button>
          </section>
          <section className="rounded-2xl border border-slate-200 dark:border-[#333] p-5 space-y-3">
            <h2 className="font-medium text-sm">Save a plugin draft</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Paste the MCP manifest generated in chat. GHOST AI validates and stores the draft in Neon under your account.</p>
            <textarea value={manifestText} onChange={(event) => setManifestText(event.target.value)} rows={12} spellCheck={false} className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent p-3 font-mono text-xs" />
            <button onClick={() => void savePluginDraft()} disabled={pluginSaving} className="px-4 py-2 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-black text-sm disabled:opacity-50">{pluginSaving ? 'Saving…' : 'Validate and save draft'}</button>
            {pluginError && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{pluginError}</p>}
          </section>
          <section className="space-y-3">
            <h2 className="font-medium text-sm">Your saved drafts</h2>
            {pluginDrafts.length === 0 ? <p className="text-xs text-slate-500 dark:text-slate-400">No saved plugin drafts yet.</p> : pluginDrafts.map((draft) => (
              <article key={draft.id} className="rounded-xl border border-slate-200 dark:border-[#333] p-3">
                <div className="font-medium text-sm">{draft.name}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">v{draft.manifest.version} · {draft.manifest.tools.length} tool(s) · Draft only</div>
                <button onClick={() => void downloadPluginScaffold(draft.id, draft.name)} className="mt-2 text-xs text-blue-600 dark:text-blue-400 hover:underline">Download generated source bundle</button>
              </article>
            ))}
          </section>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {PLUGIN_CATALOG.map((plugin) => (
              <article key={plugin.id} className="rounded-2xl border border-slate-200 dark:border-[#333] p-4 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-medium text-sm">{plugin.name}</h2>
                  <span className="text-[10px] uppercase tracking-wide text-slate-500 dark:text-slate-400">{plugin.status.replaceAll('-', ' ')}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">{plugin.description}</p>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">License: {plugin.license}</div>
                <p className="text-xs text-slate-500 dark:text-slate-400">{plugin.notes}</p>
                <a href={plugin.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex text-xs text-blue-600 dark:text-blue-400 hover:underline">Source project ↗</a>
              </article>
            ))}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-500">Draft persistence is active after migration 011. Secure isolated execution, installation, and per-plugin permission grants are still separate implementation work.</p>
        </div>
      )}

      {notConnected && <p className="text-xs text-slate-500 dark:text-slate-500">This screen is a navigation destination, not a claim that the underlying service is already active.</p>}
    </div>
  );
}
