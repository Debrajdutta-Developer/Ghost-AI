import { Plus, Search } from 'lucide-react';
import {
  RESEARCH_DOMAIN_LABELS,
  type ResearchDomain,
  type ResearchTask,
} from '../types/domain';

interface TaskContextBarProps {
  tasks: ResearchTask[];
  selectedTaskId: string | null;
  searchQuery: string;
  domainFilter: ResearchDomain | 'all';
  onSearchChange: (value: string) => void;
  onDomainFilterChange: (value: ResearchDomain | 'all') => void;
  onSelectTask: (taskId: string) => void;
  onOpenNewTask: () => void;
  showFilters?: boolean;
}

export function TaskContextBar({
  tasks,
  selectedTaskId,
  searchQuery,
  domainFilter,
  onSearchChange,
  onDomainFilterChange,
  onSelectTask,
  onOpenNewTask,
  showFilters = false,
}: TaskContextBarProps) {
  return (
    <section
      aria-label="Active research task selector"
      className="rounded-2xl bg-slate-50 dark:bg-[#1A1D24] border border-slate-200/80 dark:border-slate-800/90 p-4 space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="flex-1 min-w-0">
          <label
            htmlFor="active-task-select"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
          >
            Active Research Task ({tasks.length} available)
          </label>
          <select
            id="active-task-select"
            value={selectedTaskId ?? ''}
            onChange={(e) => onSelectTask(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl bg-white dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
          >
            {tasks.length === 0 ? (
              <option value="">No matching research tasks</option>
            ) : (
              tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.id} — {task.title}
                </option>
              ))
            )}
          </select>
        </div>

        <button
          type="button"
          onClick={onOpenNewTask}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New Task</span>
        </button>
      </div>

      {showFilters && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="relative">
            <label htmlFor="task-search" className="sr-only">
              Search research tasks
            </label>
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              id="task-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search tasks by title, ID, or question"
              className="w-full min-h-[42px] pl-10 pr-3 py-2 text-sm rounded-xl bg-white dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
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
              className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-white dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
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
      )}
    </section>
  );
}
