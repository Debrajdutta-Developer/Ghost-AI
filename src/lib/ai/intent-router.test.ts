import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyIntent, isConversationalIntent, requiresAdvancedModel } from './intent-router';

test('routes greetings without research intent', () => {
  for (const prompt of ['hi', 'hello', 'good morning', 'Hey there!']) {
    assert.equal(classifyIntent(prompt), 'GREETING', prompt);
  }
});

test('routes ordinary conversation and questions', () => {
  assert.equal(classifyIntent('how are you?'), 'GENERAL_CONVERSATION');
  assert.equal(classifyIntent('What is cache-oblivious transpose?'), 'QUESTION');
  assert.equal(isConversationalIntent('QUESTION'), true);
});

test('routes explicit scientific workflows', () => {
  assert.equal(classifyIntent('research cache-oblivious transpose'), 'RESEARCH');
  assert.equal(classifyIntent('form a hypothesis about matrix transpose'), 'HYPOTHESIS');
  assert.equal(classifyIntent('design an experiment for matrix transpose'), 'EXPERIMENT');
  assert.equal(classifyIntent('analyze this evidence and results'), 'EVIDENCE_ANALYSIS');
  assert.equal(classifyIntent('verify this mathematical claim'), 'VERIFICATION');
});

test('routes coding and defensive cybersecurity requests', () => {
  assert.equal(classifyIntent('debug this TypeScript function'), 'CODING');
  assert.equal(classifyIntent('how do I secure my API?'), 'CYBERSECURITY_DEFENSE');
});


test('uses the default model for ordinary prompts and the advanced model for complex work', () => {
  assert.equal(requiresAdvancedModel('What is a cache?', 'QUESTION'), false);
  assert.equal(requiresAdvancedModel('Hi', 'GREETING'), false);
  assert.equal(requiresAdvancedModel('Give a rigorous formal proof and derive the complexity bounds', 'QUESTION'), true);
  assert.equal(requiresAdvancedModel('Design an experiment with controls, metrics, and a reproducible protocol', 'EXPERIMENT'), true);
});


test('routes Bengali research, verification, experiment, coding, and cybersecurity requests', () => {
  assert.equal(classifyIntent('এই বিষয়টি নিয়ে গবেষণা করো'), 'RESEARCH');
  assert.equal(classifyIntent('এই দাবিটির সত্যতা যাচাই করো'), 'VERIFICATION');
  assert.equal(classifyIntent('একটি পরীক্ষার নকশা তৈরি করো'), 'EXPERIMENT');
  assert.equal(classifyIntent('এই Python কোডের বাগ ঠিক করো'), 'CODING');
  assert.equal(classifyIntent('সাইবার নিরাপত্তা নিয়ে একটি নিরাপদ audit করো'), 'CYBERSECURITY_DEFENSE');
  assert.equal(classifyIntent('কীভাবে এই ধারণাটি কাজ করে'), 'QUESTION');
});
