/** Deterministic first-pass intent routing. No model call is needed for obvious greetings. */
export const INTENTS = [
  'GREETING',
  'GENERAL_CONVERSATION',
  'QUESTION',
  'RESEARCH',
  'HYPOTHESIS',
  'EXPERIMENT',
  'EVIDENCE_ANALYSIS',
  'VERIFICATION',
  'CODING',
  'CYBERSECURITY_DEFENSE',
] as const;

export type ConversationIntent = (typeof INTENTS)[number];

const GREETING = /^(hi|hello|hey|hiya|good morning|good afternoon|good evening|good night|namaste|হাই|হ্যালো|নমস্কার)(?:\s+there)?[!.\s]*$/i;
const GENERAL = /^(how are you|how's it going|what's up|thanks|thank you|who are you|what can you do|nice to meet you|তুমি কেমন আছো|ধন্যবাদ)[?!.\s]*$/i;

export function classifyIntent(input: string): ConversationIntent {
  const text = input.trim();
  const normalized = text.toLowerCase().replace(/\s+/g, ' ');

  if (GREETING.test(normalized)) return 'GREETING';
  if (GENERAL.test(normalized)) return 'GENERAL_CONVERSATION';

  if (/\b(defensive cybersecurity|cybersecurity defense|secure my|secure our|security audit|vulnerability assessment|authorized security|hardening|threat detection|incident response)\b|সাইবার নিরাপত্তা|নিরাপত্তা নিরীক্ষা|দুর্বলতা মূল্যায়ন|অনুপ্রবেশ শনাক্ত|ঘটনা প্রতিক্রিয়া|সিস্টেম সুরক্ষা/i.test(text)) {
    return 'CYBERSECURITY_DEFENSE';
  }
  if (/\b(verify|validate|prove|disprove|check whether|is this claim true|test the validity)\b|যাচাই কর|যাচাই করো|সত্যতা|প্রমাণ কর|ভুল প্রমাণ|যাচাই করতে/i.test(text)) {
    return 'VERIFICATION';
  }
  if (/\b(analy[sz]e|assess|critique|compare)\b.{0,60}\b(evidence|sources|data|results|findings)\b|\b(evidence|sources|data|results|findings)\b.{0,60}\b(analy[sz]e|assess|critique)\b|প্রমাণ বিশ্লেষণ|তথ্য বিশ্লেষণ|উৎস বিশ্লেষণ|ফলাফল বিশ্লেষণ/i.test(text)) {
    return 'EVIDENCE_ANALYSIS';
  }
  if (/\b(design|plan|propose|run)\b.{0,40}\b(experiment|study|benchmark|trial)\b|\b(experiment|benchmark)\b.{0,40}\b(design|plan|protocol)\b|পরীক্ষার নকশা|পরীক্ষা পরিকল্পনা|পরীক্ষণ পরিকল্পনা|বেঞ্চমার্ক তৈরি/i.test(text)) {
    return 'EXPERIMENT';
  }
  if (/\b(hypothesis|hypotheses|hypothesize|form a theory|testable claim)\b|অনুমান তৈরি|হাইপোথিসিস|পরীক্ষাযোগ্য দাবি/i.test(text)) {
    return 'HYPOTHESIS';
  }
  if (/\b(write|debug|review|refactor|explain)\b.{0,40}\b(code|typescript|javascript|python|sql|function|class|api|program)\b|\b(code|typescript|javascript|python|sql|function|class|api|program)\b.{0,40}\b(error|bug|debug|implement|write)\b|কোড লিখ|কোড তৈরি|কোড বিশ্লেষণ|বাগ ঠিক|ডিবাগ|প্রোগ্রাম তৈরি/i.test(text)) {
    return 'CODING';
  }
  if (/\b(research|investigate|explore|conduct a study|systematic review|deep dive)\b|গবেষণা কর|গবেষণা|অনুসন্ধান কর|তদন্ত কর|গভীর বিশ্লেষণ/i.test(text)) {
    return 'RESEARCH';
  }
  if (/\?|^(what|why|when|where|who|whom|whose|which|how|can|could|does|do|is|are|will|would)\b|^(কি|কী|কেন|কখন|কোথায়|কে|কিভাবে|কীভাবে|কোন|হবে কি|পারবে কি)/i.test(normalized)) {
    return 'QUESTION';
  }
  return 'GENERAL_CONVERSATION';
}

export function isConversationalIntent(intent: ConversationIntent): boolean {
  return intent === 'GENERAL_CONVERSATION' || intent === 'QUESTION' || intent === 'CODING';
}


/**
 * Select the advanced model only for requests that show concrete complexity signals.
 * This is deterministic, cheap, and deliberately conservative.
 */
export function requiresAdvancedModel(input: string, intent: ConversationIntent): boolean {
  const text = input.trim();
  if (!text) return false;

  const explicitComplexity =
    /\b(complex|deep[- ]dive|comprehensive|rigorous|formal proof|prove rigorously|derive|multi[- ]step|step[- ]by[- ]step|architecture|system design|root cause|optimi[sz]e|trade[- ]off|benchmark|compare and evaluate|state of the art|novel algorithm|mathematical proof|theorem)\b/i.test(text);
  const multiPart = (text.match(/[?;\n]|\b(and then|also|additionally|furthermore)\b/gi) ?? []).length >= 3;
  const longDetailedRequest = text.length >= 900;
  const inherentlyStructured = intent === 'EXPERIMENT' || intent === 'EVIDENCE_ANALYSIS' || intent === 'VERIFICATION';

  return explicitComplexity || multiPart || longDetailedRequest || inherentlyStructured;
}
