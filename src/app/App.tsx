import { useState } from 'react';
import { TopBar } from '../components/TopBar';
import { TaskSidebar } from '../components/TaskSidebar';
import { OverviewPanel } from '../components/OverviewPanel';
import { HypothesesPanel } from '../components/HypothesesPanel';
import { EvidencePanel } from '../components/EvidencePanel';
import { ExperimentsPanel } from '../components/ExperimentsPanel';
import { VerificationPanel } from '../components/VerificationPanel';
import { CreateTaskModal } from '../components/CreateTaskModal';
import { useResearchWorkspace } from './useResearchWorkspace';

export default function App() {
  const workspace = useResearchWorkspace();
  const [newTaskOpen, setNewTaskOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <TopBar
        appName={workspace.appName}
        activeSection={workspace.activeSection}
        onSelectSection={workspace.setActiveSection}
        onOpenNewTask={() => setNewTaskOpen(true)}
      />

      <div id="workspace" className="flex-1 max-w-[1440px] w-full mx-auto flex flex-col lg:flex-row">
        <TaskSidebar
          tasks={workspace.tasks}
          selectedTaskId={workspace.selectedTask?.id ?? null}
          searchQuery={workspace.searchQuery}
          domainFilter={workspace.domainFilter}
          onSearchChange={workspace.setSearchQuery}
          onDomainFilterChange={workspace.setDomainFilter}
          onSelectTask={workspace.selectTask}
        />

        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
          {!workspace.selectedTask ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3">
              <h1 className="text-lg font-semibold text-slate-900">No Research Task Selected</h1>
              <p className="text-sm text-slate-600">
                Create a research task to begin structuring evidence, hypotheses, experiments, and
                reproducible verification.
              </p>
              <button
                type="button"
                onClick={() => setNewTaskOpen(true)}
                className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 cursor-pointer"
              >
                New Task
              </button>
            </div>
          ) : workspace.activeSection === 'overview' ? (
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
        </main>
      </div>

      <CreateTaskModal
        open={newTaskOpen}
        onClose={() => setNewTaskOpen(false)}
        onCreateTask={workspace.addTask}
      />
    </div>
  );
}
