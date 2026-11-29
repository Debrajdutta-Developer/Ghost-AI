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
      className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <h2 id="create-task-heading" className="text-lg font-semibold text-slate-900">
            New Research Task
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div role="alert" className="p-3 text-sm text-rose-800 bg-rose-50 border border-rose-200 rounded-md">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="new-task-title" className="block text-xs font-medium text-slate-700 mb-1">
              Task title
            </label>
            <input
              id="new-task-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Concise scientific investigation title"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="new-task-domain" className="block text-xs font-medium text-slate-700 mb-1">
                Research domain
              </label>
              <select
                id="new-task-domain"
                value={domain}
                onChange={(e) => setDomain(e.target.value as ResearchDomain)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
              >
                {(Object.keys(RESEARCH_DOMAIN_LABELS) as ResearchDomain[]).map((key) => (
                  <option key={key} value={key}>
                    {RESEARCH_DOMAIN_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="new-task-priority" className="block text-xs font-medium text-slate-700 mb-1">
                Priority
              </label>
              <select
                id="new-task-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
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
              <label htmlFor="new-task-auth" className="block text-xs font-medium text-slate-700 mb-1">
                Defensive authorization reference (required)
              </label>
              <input
                id="new-task-auth"
                type="text"
                value={authRef}
                onChange={(e) => setAuthRef(e.target.value)}
                placeholder="e.g., SEC-AUTH-2026-099"
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label htmlFor="new-task-question" className="block text-xs font-medium text-slate-700 mb-1">
              Research question
            </label>
            <textarea
              id="new-task-question"
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Formulate the core scientific or engineering question under investigation"
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="new-task-lead" className="block text-xs font-medium text-slate-700 mb-1">
                Lead researcher
              </label>
              <input
                id="new-task-lead"
                type="text"
                value={createdBy}
                onChange={(e) => setCreatedBy(e.target.value)}
                placeholder="e.g., Dr. E. Rostova"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="new-task-limitation" className="block text-xs font-medium text-slate-700 mb-1">
                Initial scope limitation
              </label>
              <input
                id="new-task-limitation"
                type="text"
                value={limitation}
                onChange={(e) => setLimitation(e.target.value)}
                placeholder="Known boundary condition"
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md cursor-pointer"
            >
              Create Task
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
