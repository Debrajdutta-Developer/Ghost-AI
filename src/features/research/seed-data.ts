/**
 * Deterministic, domain-grounded scientific seed data for GHOST AI.
 *
 * Demonstrates strict separation of:
 *   FACT -> HYPOTHESIS -> EXPERIMENT -> VERIFICATION -> DISCOVERY
 * including failed experiments, contradicting evidence, and unverified hypotheses
 * that are intentionally blocked from discovery promotion.
 */

import type {
  DiscoveryClaim,
  Evidence,
  Experiment,
  FactStatement,
  Hypothesis,
  ResearchTask,
  Verification,
} from '../../types/domain.ts';

export interface ResearchWorkspaceData {
  tasks: ResearchTask[];
  facts: FactStatement[];
  hypotheses: Hypothesis[];
  evidence: Evidence[];
  experiments: Experiment[];
  verifications: Verification[];
  discoveries: DiscoveryClaim[];
}

export function createInitialWorkspaceData(): ResearchWorkspaceData {
  const tasks: ResearchTask[] = [
    {
      epistemicClass: 'HYPOTHESIS',
      id: 'task-algo-001',
      title: 'Cache-Oblivious Matrix Transpose Bounds',
      question:
        'Does recursive cache-oblivious block transposition reduce L1 cache misses by at least 30% on square matrices (N >= 4096) without increasing total memory traffic?',
      status: 'under_verification',
      priority: 'high',
      createdAt: '2026-11-10T09:00:00.000Z',
      updatedAt: '2026-11-24T14:20:00.000Z',
      metadata: {
        domain: 'computer_science_algorithms',
        createdBy: 'Dr. H. Sato',
        limitations: ['Evaluated on single-socket uniform memory access simulators only.'],
        tags: ['cache-hierarchy', 'algorithms', 'matrix-ops'],
      },
    },
    {
      epistemicClass: 'HYPOTHESIS',
      id: 'task-phys-002',
      title: 'Zero-Noise Extrapolation Under Correlated Dephasing',
      question:
        'Can Richardson zero-noise extrapolation preserve circuit expectation error below 1.5% when correlated 1/f flux noise dominates transmon dephasing?',
      status: 'active',
      priority: 'critical',
      createdAt: '2026-11-14T11:30:00.000Z',
      updatedAt: '2026-11-26T16:45:00.000Z',
      metadata: {
        domain: 'physics_quantum',
        createdBy: 'Dr. M. Alverez',
        limitations: ['Simulated up to 12 qubits under Markovian + pink-noise hybrid channels.'],
        tags: ['quantum-error-mitigation', 'transmon', 'dephasing'],
      },
    },
    {
      epistemicClass: 'HYPOTHESIS',
      id: 'task-cyber-003',
      title: 'Defensive Telemetry Anomaly Recall Under Replay Drift',
      question:
        'Does windowed entropy calibration lower false-negative rates on authorized synthetic lateral-movement replay traces without pushing false positives above 0.5%?',
      status: 'active',
      priority: 'high',
      createdAt: '2026-11-18T08:15:00.000Z',
      updatedAt: '2026-11-27T10:10:00.000Z',
      metadata: {
        domain: 'cybersecurity_defense',
        createdBy: 'A. Patel (Defensive Research)',
        limitations: ['Scoped strictly to isolated laboratory replay VLAN 10.200.0.0/24.'],
        cybersecurityAuthorizationRef: 'SEC-AUTH-2026-041',
        tags: ['defensive-telemetry', 'authorized-lab', 'ids-calibration'],
      },
    },
  ];

  const facts: FactStatement[] = [
    {
      epistemicClass: 'FACT',
      id: 'fact-001',
      taskId: 'task-algo-001',
      statement:
        'Naive row-major out-of-place transposition incurs O(N^2) cache misses when matrix stride exceeds L1 cache line capacity.',
      evidenceIds: ['ev-001'],
      sourceReference: 'Frigo et al., Cache-Oblivious Algorithms, FOCS 1999 (Theorem 2.1)',
      verifiedAt: '2026-11-10T09:15:00.000Z',
    },
    {
      epistemicClass: 'FACT',
      id: 'fact-002',
      taskId: 'task-phys-002',
      statement:
        'Unmitigated 8-qubit GHZ state preparation exhibits 6.8% fidelity degradation under 1/f flux noise amplitude 4e-6 Phi_0.',
      evidenceIds: ['ev-003'],
      sourceReference: 'CryoSim Benchmark Suite v3.4 (Run #CS-882)',
      verifiedAt: '2026-11-15T13:00:00.000Z',
    },
    {
      epistemicClass: 'FACT',
      id: 'fact-003',
      taskId: 'task-cyber-003',
      statement:
        'Static threshold baselines produced a 2.1% false-positive rate during scheduled authorized backup bursts on VLAN 10.200.0.0/24.',
      evidenceIds: ['ev-005'],
      sourceReference: 'Authorized Lab Telemetry Audit Log #LAB-2026-19',
      verifiedAt: '2026-11-19T12:00:00.000Z',
    },
  ];

  const hypotheses: Hypothesis[] = [
    {
      epistemicClass: 'HYPOTHESIS',
      id: 'hyp-001',
      taskId: 'task-algo-001',
      statement:
        'Recursive 32-element base-case block transposition reduces L1 data cache misses by >= 35% for N = 4096 and N = 8192 matrices.',
      falsificationCriteria:
        'Refuted if deterministic cache simulation records < 35% L1 miss reduction on either N = 4096 or N = 8192.',
      confidence: 0.87,
      supportingEvidenceIds: ['ev-001', 'ev-002'],
      contradictingEvidenceIds: [],
      status: 'under_test',
      limitations: ['Assumes contiguous 64-byte aligned row-major memory layout.'],
      createdAt: '2026-11-11T10:00:00.000Z',
      updatedAt: '2026-11-24T14:00:00.000Z',
    },
    {
      epistemicClass: 'HYPOTHESIS',
      id: 'hyp-002',
      taskId: 'task-phys-002',
      statement:
        'Second-order Richardson noise scaling keeps expectation error below 1.5% across correlated 1/f dephasing channels.',
      falsificationCriteria:
        'Refuted if expectation error exceeds 1.5% under calibrated low-frequency drift.',
      confidence: 0.42,
      supportingEvidenceIds: ['ev-003'],
      contradictingEvidenceIds: ['ev-004'],
      status: 'under_test',
      limitations: ['Assumes pulse stretching scales noise uniformly without introducing coherent leakage.'],
      createdAt: '2026-11-15T14:00:00.000Z',
      updatedAt: '2026-11-26T16:40:00.000Z',
    },
    {
      epistemicClass: 'HYPOTHESIS',
      id: 'hyp-003',
      taskId: 'task-cyber-003',
      statement:
        'Rolling 15-minute entropy normalization reduces false positives below 0.5% while preserving >= 96% recall on synthetic replay logs.',
      falsificationCriteria:
        'Refuted if false positive rate exceeds 0.5% or recall drops below 96% on held-out authorized traces.',
      confidence: 0.68,
      supportingEvidenceIds: ['ev-005'],
      contradictingEvidenceIds: [],
      status: 'under_test',
      limitations: ['Only evaluated on single-subnet synthetic replay logs; live enterprise traffic untested.'],
      createdAt: '2026-11-19T13:00:00.000Z',
      updatedAt: '2026-11-27T10:05:00.000Z',
    },
  ];

  const evidence: Evidence[] = [
    {
      epistemicClass: 'FACT',
      id: 'ev-001',
      taskId: 'task-algo-001',
      hypothesisId: 'hyp-001',
      source: 'CacheGrind Deterministic Trace #CG-4096-A',
      claim:
        'Recursive 32x32 base-case transpose achieved 41.4% fewer L1 data cache misses than row-major baseline at N = 4096.',
      reliability: 'high',
      relationship: 'supporting',
      timestamp: '2026-11-18T11:20:00.000Z',
      limitations: ['Single-threaded trace with 32KB 8-way associative L1 model.'],
    },
    {
      epistemicClass: 'FACT',
      id: 'ev-002',
      taskId: 'task-algo-001',
      hypothesisId: 'hyp-001',
      source: 'CacheGrind Deterministic Trace #CG-8192-B',
      claim:
        'Independent N = 8192 run measured 43.1% L1 miss reduction with zero increase in total memory writebacks.',
      reliability: 'high',
      relationship: 'supporting',
      timestamp: '2026-11-22T15:10:00.000Z',
      limitations: ['Ignores hardware stride prefetcher interactions on physical silicon.'],
    },
    {
      epistemicClass: 'FACT',
      id: 'ev-003',
      taskId: 'task-phys-002',
      hypothesisId: 'hyp-002',
      source: 'CryoSim Markovian Baseline Run #CS-882',
      claim:
        'Under purely uncorrelated white dephasing, Richardson extrapolation reduced expectation error from 6.8% to 1.1%.',
      reliability: 'high',
      relationship: 'supporting',
      timestamp: '2026-11-20T09:40:00.000Z',
      limitations: ['White-noise regime only; excludes low-frequency 1/f correlation.'],
    },
    {
      epistemicClass: 'FACT',
      id: 'ev-004',
      taskId: 'task-phys-002',
      hypothesisId: 'hyp-002',
      source: 'CryoSim Correlated 1/f Stress Run #CS-904',
      claim:
        'When 1/f flux correlation time exceeds gate sequence duration, pulse stretching amplified coherent bias to 3.4% error.',
      reliability: 'high',
      relationship: 'contradicting',
      timestamp: '2026-11-25T17:15:00.000Z',
      limitations: ['Tested with fixed stretch factors (1x, 1.5x, 2x) only.'],
    },
    {
      epistemicClass: 'FACT',
      id: 'ev-005',
      taskId: 'task-cyber-003',
      hypothesisId: 'hyp-003',
      source: 'Authorized Lab Replay Harness #LAB-2026-19',
      claim:
        'Windowed entropy normalization held false-positive rate at 0.34% with 97.2% recall across Replay Split A.',
      reliability: 'moderate',
      relationship: 'supporting',
      timestamp: '2026-11-26T10:30:00.000Z',
      limitations: ['Single synthetic replay split; requires independent second replication.'],
    },
  ];

  const experiments: Experiment[] = [
    {
      epistemicClass: 'EXPERIMENT',
      id: 'exp-001',
      taskId: 'task-algo-001',
      hypothesisId: 'hyp-001',
      objective: 'Measure deterministic L1 miss delta for N = 4096 square float64 transpose.',
      methodology:
        'Compare naive double-loop transpose against recursive cache-oblivious transpose (base=32) under fixed cache model.',
      inputs: { matrixN: 4096, baseBlock: 32, dtype: 'float64', l1Kb: 32 },
      expectedResult: 'L1 miss reduction >= 35% with matching output matrix checksum.',
      actualResult: '41.4% L1 miss reduction; SHA-256 output matrix parity confirmed.',
      status: 'succeeded',
      reproducibility: {
        deterministic: true,
        seed: 4096,
        environment: 'sandbox-linux-x64 / cachesim-4.2',
        codeRevision: 'a1b2c3d4',
        replicationCount: 1,
      },
      limitations: ['Single-core deterministic cache model without NUMA effects.'],
      startedAt: '2026-11-18T11:00:00.000Z',
      completedAt: '2026-11-18T11:18:00.000Z',
    },
    {
      epistemicClass: 'EXPERIMENT',
      id: 'exp-002',
      taskId: 'task-algo-001',
      hypothesisId: 'hyp-001',
      objective: 'Independent replication at N = 8192 with distinct seed and allocation offset.',
      methodology:
        'Execute identical recursive block transpose protocol on 8192x8192 matrix with 64-byte aligned allocation.',
      inputs: { matrixN: 8192, baseBlock: 32, dtype: 'float64', l1Kb: 32 },
      expectedResult: 'L1 miss reduction >= 35% matching N = 4096 trend.',
      actualResult: '43.1% L1 miss reduction; zero memory traffic regression.',
      status: 'succeeded',
      reproducibility: {
        deterministic: true,
        seed: 8192,
        environment: 'sandbox-linux-x64 / cachesim-4.2',
        codeRevision: 'a1b2c3d4',
        replicationCount: 1,
      },
      limitations: ['Evaluated on power-of-two square matrices only.'],
      startedAt: '2026-11-22T14:40:00.000Z',
      completedAt: '2026-11-22T15:08:00.000Z',
    },
    {
      epistemicClass: 'EXPERIMENT',
      id: 'exp-003',
      taskId: 'task-phys-002',
      hypothesisId: 'hyp-002',
      objective: 'Stress-test Richardson extrapolation under 1/f correlated flux noise.',
      methodology:
        'Apply pulse stretch factors (1.0, 1.5, 2.0) to 8-qubit GHZ circuit under correlated pink-noise channel.',
      inputs: { qubits: 8, noiseModel: '1/f-flux', stretchFactors: '1.0,1.5,2.0' },
      expectedResult: 'Extrapolated expectation error remains < 1.5%.',
      actualResult: 'Extrapolated error diverged to 3.4% due to non-Markovian coherent drift.',
      status: 'failed',
      failureReason: 'Correlated low-frequency flux drift violated linear noise-scaling assumption.',
      reproducibility: {
        deterministic: true,
        seed: 904,
        environment: 'sandbox-quantum-sim / cryosim-3.4',
        codeRevision: 'f9e8d7c6',
        replicationCount: 1,
      },
      limitations: ['Pulse stretching tested without dynamical decoupling interleaving.'],
      startedAt: '2026-11-25T16:30:00.000Z',
      completedAt: '2026-11-25T17:12:00.000Z',
    },
    {
      epistemicClass: 'EXPERIMENT',
      id: 'exp-004',
      taskId: 'task-cyber-003',
      hypothesisId: 'hyp-003',
      objective: 'First replication of windowed entropy calibration on authorized replay Split A.',
      methodology:
        'Replay sanitized benign + synthetic anomaly flow logs in isolated sandbox VLAN and measure FPR/recall.',
      inputs: { windowMinutes: 15, split: 'A', authRef: 'SEC-AUTH-2026-041' },
      expectedResult: 'FPR < 0.5% and recall >= 96%.',
      actualResult: 'FPR = 0.34%, recall = 97.2% (single replication completed).',
      status: 'succeeded',
      reproducibility: {
        deterministic: true,
        seed: 2026,
        environment: 'isolated-lab-sandbox / replay-2.1',
        codeRevision: '7c8b9a10',
        replicationCount: 1,
      },
      limitations: ['Needs independent replication on Replay Split B before verification can pass.'],
      startedAt: '2026-11-26T09:45:00.000Z',
      completedAt: '2026-11-26T10:28:00.000Z',
    },
  ];

  const verifications: Verification[] = [
    {
      epistemicClass: 'VERIFICATION',
      id: 'ver-002',
      taskId: 'task-phys-002',
      targetType: 'hypothesis',
      targetId: 'hyp-002',
      method: 'Deterministic Evidence & Replication Audit',
      evidenceIds: ['ev-003', 'ev-004'],
      experimentIds: ['exp-003'],
      resultSummary:
        'Rejected due to contradicting evidence (ev-004) and failed correlated noise experiment (exp-003).',
      checks: [
        {
          name: 'Evidence sufficiency and non-contradiction',
          passed: false,
          details: '1 reliable supporting record(s), 1 contradicting record(s).',
        },
        {
          name: 'Reproducible deterministic replications',
          passed: false,
          details: '0 deterministic replication(s) completed; threshold requires 2. 1 failed/aborted run(s) tracked.',
        },
        {
          name: 'Limitations and uncertainty documented',
          passed: true,
          details: '4 explicit limitation(s) recorded across hypothesis, evidence, and experiments.',
        },
      ],
      reproducible: false,
      replicationCount: 0,
      confidence: 0.42,
      verifier: 'GHOST Verification Engine',
      status: 'rejected',
      limitations: [
        'Pulse stretching tested without dynamical decoupling interleaving.',
        'Failed/aborted experiment (exp-003): Correlated low-frequency flux drift violated linear noise-scaling assumption.',
      ],
      verifiedAt: '2026-11-26T16:45:00.000Z',
    },
  ];

  return {
    tasks,
    facts,
    hypotheses,
    evidence,
    experiments,
    verifications,
    discoveries: [],
  };
}
