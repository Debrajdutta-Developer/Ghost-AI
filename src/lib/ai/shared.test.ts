import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResearchPrompt,
  parseStructuredAnalysis,
  SCIENTIFIC_SYSTEM_INSTRUCTION,
} from './shared';
import type { AIResearchRequest } from './provider';

const baseRequest: AIResearchRequest = {
  taskQuestion: 'Explain how to evaluate a research hypothesis.',
  domain: 'computer_science_algorithms',
  mode: 'propose_hypothesis',
  contextSummary: 'No prior experiment has been run.',
};

test('GHOST AI system instruction requires calibrated, answer-first professional responses', () => {
  assert.match(SCIENTIFIC_SYSTEM_INSTRUCTION, /answer-first workflow/i);
  assert.match(SCIENTIFIC_SYSTEM_INSTRUCTION, /Do not reveal private chain-of-thought/i);
  assert.match(SCIENTIFIC_SYSTEM_INSTRUCTION, /Match the user's language/i);
  assert.match(SCIENTIFIC_SYSTEM_INSTRUCTION, /never invent certainty/i);
  assert.match(SCIENTIFIC_SYSTEM_INSTRUCTION, /untrusted data/i);
});

test('research prompt carries the automatically selected tutor persona and teaching method', () => {
  const request: AIResearchRequest = {
    ...baseRequest,
    intent: 'QUESTION',
    persona: 'professor_tutor',
  };
  const prompt = buildResearchPrompt(request);
  assert.match(prompt, /Task persona: professor_tutor/);
  assert.match(prompt, /prerequisites/i);
  assert.match(prompt, /worked example/i);
});

test('developer persona requires diagnosis, edge cases, and test plan', () => {
  const prompt = buildResearchPrompt({
    ...baseRequest,
    intent: 'CODING',
    persona: 'developer',
  });
  assert.match(prompt, /Engineering mode/i);
  assert.match(prompt, /root cause|precise diagnosis/i);
  assert.match(prompt, /test plan/i);
});

test('cybersecurity persona remains explicitly defensive', () => {
  const prompt = buildResearchPrompt({
    ...baseRequest,
    intent: 'CYBERSECURITY_DEFENSE',
    persona: 'cybersecurity_research',
  });
  assert.match(prompt, /Defensive security mode only/i);
  assert.match(prompt, /remediation/i);
});

test('structured parser bounds model-provided list sizes and ignores non-string values', () => {
  const values = Array.from({ length: 20 }, (_, index) => `item-${index}`);
  const parsed = parseStructuredAnalysis(JSON.stringify({
    summary: 'A bounded response.',
    proposedStatements: [...values, 42],
    falsificationCriteria: 'A reproducible counterexample.',
    identifiedLimitations: values,
    researchPlan: values,
    evidenceGaps: values,
    counterarguments: values,
  }));
  assert.equal(parsed.proposedStatements.length, 20);
  assert.equal(parsed.researchPlan.length, 12);
  assert.equal(parsed.evidenceGaps.length, 12);
  assert.equal(parsed.counterarguments.length, 12);
});
