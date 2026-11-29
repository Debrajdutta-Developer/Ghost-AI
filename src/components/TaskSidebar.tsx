import { Search } from 'lucide-react';
import {
  RESEARCH_DOMAIN_LABELS,
  type ResearchDomain,
  type ResearchTask,
} from '../types/domain';

interface TaskSidebarProps {
  tasks: ResearchTask[];
  selectedTaskId: string | null;
  searchQuery: string;
  domainFilter: ResearchDomain | 'all';
  onSearchChange: (value: string) => void;
  onDomainFilterChange: (value: ResearchDomain | 'all') => void;
  onSelectTask: (taskId: string) => void;
}

const STATUS_LABELS: Record<ResearchTask['status'], string> = {
  proposed: 'Proposed',
  active: 'Active',
  under_verification: 'Under Verification',
  completed: 'Completed',
  blocked: 'Blocked',
  archived: 'Archived',
};

export function TaskSidebar({
  tasks,
  selectedTaskId,
  searchQuery,
  domainFilter,
  onSearchChange,
  onDomainFilterChange,
  onSelectTask,
}: TaskSidebarProps) {
  return (
    <aside
      aria-label="Research tasks"
      className="w-full lg:w-80 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col"
    >
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Research Tasks</h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {tasks.length} listed
          </span>
        </div>

        <div className="relative">
          <label htmlFor="task-search" className="sr-only">
            Search research tasks
          </label>
          <Search
            aria-hidden="true"
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            id="task-search"
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter by title or question"
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="domain-filter" className="sr-only">
            Filter by domain
          </label>
          <select
            id="domain-filter"
            value={domainFilter}
            onChange={(e) => onDomainFilterChange(e.target.value as ResearchDomain | 'all')}
            className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:bg-white focus:border-blue-600 focus:outline-none"
          >
            <option value="all">All research domains</option>
            {(Object.keys(RESEARCH_DOMAIN_LABELS) as ResearchDomain[]).map((domain) => (
              <option key={domain} value={domain}>
                {RESEARCH_DOMAIN_LABELS[domain]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="divide-y divide-slate-200 overflow-y-auto">
        {tasks.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">
            No research tasks match the current filter.
          </div>
        ) : (
          tasks.map((task) => {
            const isSelected = task.id === selectedTaskId;
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => onSelectTask(task.id)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  isSelected ? 'bg-slate-100' : 'bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 mb-1">
                  <span className="font-mono tabular-nums truncate">{task.id}</span>
                  <span className="whitespace-nowrap shrink-0">{STATUS_LABELS[task.status]}</span>
                </div>
                <p className="text-sm font-semibold text-slate-900 leading-snug mb-1.5">
                  {task.title}
                </p>
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <span className="truncate">{RESEARCH_DOMAIN_LABELS[task.metadata.domain]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize shrink-0">{task.priority}</span>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
