import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { CreateResearchTaskInput } from '../features/research/task-service';
import {
  RESEARCH_DOMAIN_LABELS,
  type ResearchDomain,
  type TaskPriority,
} from '../types/domain';

interface CreateTaskModalProps {
  open: boolean;
  onClose: () => void;
  onCreateTask: (input: CreateResearchTaskInput) => void;
}

export function CreateTaskModal({ open, onClose, onCreateTask }: CreateTaskModalProps) {
  const [title, setTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [domain, setDomain] = useState<ResearchDomain>('mathematics_theoretical');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [createdBy, setCreatedBy] = useState('');
  const [limitation, setLimitation] = useState('');
  const [authRef, setAuthRef] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!open) {
    return null;
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      onCreateTask({
        title,
        question,
        domain,
        priority,
        createdBy,
        limitations: limitation.trim() ? [limitation.trim()] : [],
        cybersecurityAuthorizationRef: authRef.trim() || undefined,
      });
      setTitle('');
      setQuestion('');
      setCreatedBy('');
      setLimitation('');
      setAuthRef('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create research task.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-task-heading"
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-[#1A1D24] border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl p-5 sm:p-6 space-y-5 max-h-[90dvh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <h2 id="create-task-heading" className="text-lg font-semibold text-slate-900 dark:text-slate-50">
            New Research Task
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3.5 text-sm text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 rounded-xl"
            >
              {error}
            </div>
          )}

          <div>
            <label htmlFor="new-task-title" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Task title
            </label>
            <input
              id="new-task-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Concise scientific investigation title"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#13151A] focus:border-blue-600 dark:focus:border-blue-400 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="new-task-domain" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Research domain
              </label>
              <select
                id="new-task-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value as ResearchDomain)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(RESEARCH_DOMAIN_LABELS) as ResearchDomain[]).map((key) => (
                  <option key={key} value={key}>
                    {RESEARCH_DOMAIN_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="new-task-priority" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Priority
              </label>
              <select
                id="new-task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          {domain === 'cybersecurity_defense' && (
            <div>
              <label htmlFor="new-task-auth" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Defensive authorization reference (required)
              </label>
              <input
                id="new-task-auth"
                type="text"
                value={authRef}
                onChange={(e) => setAuthRef(e.target.value)}
                placeholder="e.g., SEC-AUTH-2026-099"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm font-mono bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          <div>
            <label htmlFor="new-task-question" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Research question
            </label>
            <textarea
              id="new-task-question"
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Formulate the core scientific or engineering question under investigation"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="new-task-lead" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Lead researcher
              </label>
              <input
                id="new-task-lead"
                type="text"
                value={createdBy}
                onChange={(e) => setCreatedBy(e.target.value)}
                placeholder="e.g., Dr. E. Rostova"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>
            <div>
              <label htmlFor="new-task-limitation" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Initial scope limitation
              </label>
              <input
                id="new-task-limitation"
                type="text"
                value={limitation}
                onChange={(e) => setLimitation(e.target.value)}
                placeholder="Known boundary condition"
                className="w-full min-h-[44px] px-3.5 py-2 text-sm bg-slate-50 dark:bg-[#13151A] border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#232834] hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-sm font-medium text-white dark:text-slate-900 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white rounded-xl cursor-pointer"
            >
              Create Task
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
