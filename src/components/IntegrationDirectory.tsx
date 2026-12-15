import { ArrowUpRight, CalendarDays, Cloud, Database, FileText, Github, Mail, Server, Smartphone } from 'lucide-react';

type IntegrationStatus = 'available' | 'owner-setup' | 'planned' | 'external';

interface IntegrationEntry {
  id: string;
  name: string;
  description: string;
  status: IntegrationStatus;
  detail: string;
  icon: typeof Github;
  href?: string;
  linkLabel?: string;
}

const INTEGRATIONS: IntegrationEntry[] = [
  { id: 'github', name: 'GitHub', description: 'Connect your GitHub identity for the existing profile and repository capability roadmap.', status: 'owner-setup', detail: 'OAuth flow is implemented. Live consent and repository-scoped permissions still need owner verification.', icon: Github },
  { id: 'google-drive', name: 'Google Drive', description: 'Connect Drive for app-created backup inventory and the existing backup workflow.', status: 'owner-setup', detail: 'Drive OAuth flow is implemented with the drive.file scope. Complete owner consent and a staging round-trip.', icon: FileText },
  { id: 'cloudflare', name: 'Cloudflare', description: 'Connect a least-privilege token for read-only Pages project inspection.', status: 'owner-setup', detail: 'The read-only connection path exists. Supply and verify an owner-issued token in the secure connection panel.', icon: Cloud },
  { id: 'neon', name: 'Neon', description: 'Connect Neon for read-only project and branch inspection.', status: 'owner-setup', detail: 'The read-only connection path exists. Supply and verify an owner-issued API key in the secure connection panel.', icon: Database },
  { id: 'artemis', name: 'Google ARTEMIS', description: 'Android app UI automation and test execution through Google’s local ARTEMIS MCP server.', status: 'planned', detail: 'ARTEMIS is a separate local runtime, not a hosted AI model. It needs an Android device with ADB debugging or an emulator. GHOST AI cannot reach a private phone from its cloud backend without a separately secured device bridge; in-app execution is not enabled yet.', icon: Smartphone, href: 'https://github.com/google/artemis', linkLabel: 'View official repository' },
  { id: 'gmail', name: 'Gmail', description: 'Email search, reading, labels and draft workflows inside GHOST AI.', status: 'planned', detail: 'Gmail OAuth, scopes and server-side mailbox routes are not implemented in this application yet.', icon: Mail },
  { id: 'calendar', name: 'Google Calendar', description: 'View calendars, search events and manage scheduling from the workspace.', status: 'planned', detail: 'Calendar OAuth and event routes are not implemented in this application yet.', icon: CalendarDays },
  { id: 'render', name: 'Render', description: 'Inspect GHOST AI services, deploys, logs and environment configuration.', status: 'external', detail: 'In-app Render management is not implemented. Open the Render dashboard directly for now.', icon: Server, href: 'https://dashboard.render.com/' },
];

const STATUS_LABELS: Record<IntegrationStatus, string> = {
  available: 'Available',
  'owner-setup': 'Owner setup required',
  planned: 'Not connected yet',
  external: 'External dashboard',
};

function statusClass(status: IntegrationStatus): string {
  if (status === 'owner-setup') return 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300';
  if (status === 'available') return 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300';
  if (status === 'external') return 'bg-blue-50 text-blue-800 dark:bg-blue-500/10 dark:text-blue-300';
  return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
}

export function IntegrationDirectory() {
  return (
    <section className="space-y-4" aria-labelledby="integration-directory-title">
      <div>
        <h2 id="integration-directory-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">Apps & integrations</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
          Connect external services using least-privilege access. A listed integration is not necessarily live-connected.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {INTEGRATIONS.map((integration) => {
          const Icon = integration.icon;
          const card = (
            <div className="h-full rounded-2xl border border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#1A1D24] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-[#252a33] text-slate-700 dark:text-slate-200">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-medium ${statusClass(integration.status)}`}>{STATUS_LABELS[integration.status]}</span>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{integration.name}</h3>
                <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{integration.description}</p>
              </div>
              <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">{integration.detail}</p>
              {integration.href && <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-300">{integration.linkLabel ?? 'Open dashboard'} <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /></span>}
            </div>
          );
          return integration.href ? (
            <a key={integration.id} href={integration.href} target="_blank" rel="noopener noreferrer" className="block rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-blue-500" aria-label={`Open ${integration.name} resource in a new tab`}>{card}</a>
          ) : <div key={integration.id}>{card}</div>;
        })}
      </div>
      <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">
        Gmail and Calendar are deliberately shown as planned—not as working connections. No credentials are requested for those services yet.
      </p>
    </section>
  );
}
