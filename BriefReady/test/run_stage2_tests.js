/**
 * run_stage2_tests.js
 * Tests for Stage 2: question generation, answer processing, brief updating.
 */

const fs   = require('fs');
const path = require('path');
const dir  = path.join(__dirname, '..', 'js');

// Load all modules
const modules = [
  'textProcessor.js', 'contextDetector.js', 'classifier.js',
  'quotationMatcher.js', 'briefGenerator.js', 'missingDetector.js',
  'analyzer.js', 'questionGenerator.js', 'answerProcessor.js', 'briefUpdater.js'
];
for (const mod of modules) {
  let code = fs.readFileSync(path.join(dir, mod), 'utf8');
  code = code.replace(/^(const\s+)(\w+)(\s*=\s*\(\s*\(\s*\)\s*=>)/m, 'globalThis.$2 = (()=>');
  new Function('require', code)(require);
}

// ── Helpers ────────────────────────────────────────────────────────────────
let passed = 0, failed = 0;

function assert(cond, msg) {
  if (cond) { console.log(`  ✓ ${msg}`); passed++; }
  else       { console.error(`  ✗ FAIL: ${msg}`); failed++; }
}

function run(name, fn) {
  console.log(`\n${'─'.repeat(60)}\nTEST: ${name}\n${'─'.repeat(60)}`);
  fn();
}

// ── Shared analysis fixtures ───────────────────────────────────────────────

function analyse(text) { return Analyzer.analyse(text); }

// ── Test 1: Question generation — website ─────────────────────────────────
run('Stage 2 Test 1 — Website questions generated', () => {
  const r = analyse('Build a five-page bakery website with a gallery and contact form.');
  const qs = QuestionGenerator.generate(r);
  console.log('  Questions:', qs.map(q => `[${q.priority}] ${q.text.substring(0,50)}`).join('\n    '));

  assert(qs.length > 0, 'Questions generated');
  assert(qs.some(q => /content/i.test(q.text)), 'Content responsibility question generated');
  assert(qs.some(q => q.priority === 'high'), 'At least one high-priority question');
  assert(!qs.some(q => /gallery|contact form/i.test(q.sourceFinding?.label || '')),
    'No question for already-confirmed gallery or contact form');
});

// ── Test 2: Answer processing — clear answer ──────────────────────────────
run('Stage 2 Test 2 — Clear content responsibility answer', () => {
  const r = analyse('Build a five-page bakery website with a gallery and contact form.');
  const qs = QuestionGenerator.generate(r);
  const contentQ = qs.find(q => /content/i.test(q.text));
  assert(!!contentQ, 'Content question exists');
  if (!contentQ) return;

  const pa = AnswerProcessor.process('Yes, we will provide all text and images.', contentQ, r);
  console.log('  Processed:', pa.status, '|', pa.value);
  assert(pa.status === 'clear', 'Answer classified as clear');
  assert(pa.briefEntry !== null, 'Brief entry generated');
  assert(/content/i.test(pa.briefEntry?.label || ''), 'Brief entry label relates to content');
});

// ── Test 3: Mobile platform answer ────────────────────────────────────────
run('Stage 2 Test 3 — Platform answer (Android and iOS)', () => {
  const r = analyse('Build a food delivery application.');
  const qs = QuestionGenerator.generate(r);
  const platformQ = qs.find(q => /platform/i.test(q.text));
  assert(!!platformQ, 'Platform question generated');
  if (!platformQ) return;

  const pa = AnswerProcessor.process('Android and iOS.', platformQ, r);
  console.log('  Processed:', pa.status, '|', pa.value);
  assert(pa.status === 'clear', 'Platform answer clear');
  assert(/android/i.test(pa.value) && /ios/i.test(pa.value), 'Both platforms detected');
  assert(pa.briefEntry?.label === 'Target Platform', 'Brief entry label is Target Platform');
});

// ── Test 4: Incomplete duration answer ────────────────────────────────────
run('Stage 2 Test 4 — Vague duration answer flagged as incomplete', () => {
  const r = analyse('Edit promotional videos for a business.');
  const qs = QuestionGenerator.generate(r);
  const durationQ = qs.find(q => /duration|length|long/i.test(q.text));
  assert(!!durationQ, 'Duration question generated');
  if (!durationQ) return;

  const pa = AnswerProcessor.process('Short videos.', durationQ, r);
  console.log('  Processed:', pa.status, '|', pa.issue);
  assert(pa.status === 'incomplete', 'Vague duration flagged as incomplete');
  assert(!!pa.followUpText, 'Follow-up question generated');
  assert(pa.briefEntry === null, 'No brief entry for incomplete answer');
});

// ── Test 5: Colour answer ─────────────────────────────────────────────────
run('Stage 2 Test 5 — Colour preference answer', () => {
  const r = analyse('Create a logo and branding materials.');
  const qs = QuestionGenerator.generate(r);
  const colourQ = qs.find(q => /colou?r/i.test(q.text));
  assert(!!colourQ, 'Colour question generated');
  if (!colourQ) return;

  const pa = AnswerProcessor.process('Blue and white.', colourQ, r);
  console.log('  Processed:', pa.status, '|', pa.value);
  assert(pa.status === 'clear', 'Colour answer clear');
  assert(/blue/i.test(pa.value) && /white/i.test(pa.value), 'Both colours detected');
});

// ── Test 6: Contradiction — page count ────────────────────────────────────
run('Stage 2 Test 6 — Contradicting confirmed page count', () => {
  const r = analyse('Build a five-page portfolio website with a gallery and contact form.');
  const qs = QuestionGenerator.generate(r);

  // Manually create a page count question as if generated from a missing/unclear finding
  const fakeFinding = { id: 'page_count', label: 'Number of Pages' };
  const fakeQ = {
    id: 'q_page_count',
    text: 'How many pages?',
    why: 'Defines scope.',
    priority: 'high',
    sourceType: 'unclear',
    sourceFinding: fakeFinding,
    status: 'unanswered',
    answer: null,
    processedAnswer: null,
    followUp: null,
  };

  const pa = AnswerProcessor.process('Actually, we only need three pages.', fakeQ, r);
  console.log('  Processed:', pa.status, '|', pa.issue?.substring(0,80));
  assert(pa.status === 'contradictory', 'Contradiction with confirmed 5 pages detected');
  assert(!!pa.followUpText, 'Follow-up generated for contradiction');
  assert(pa.briefEntry === null, 'No brief entry created for contradiction');
});

// ── Test 7: Unanswered / skipped question ─────────────────────────────────
run('Stage 2 Test 7 — Unanswered question stays unresolved', () => {
  const r = analyse('Build a food delivery application.');
  const qs = QuestionGenerator.generate(r);

  // Simulate skipping the first high-priority question
  const highQ = qs.find(q => q.priority === 'high');
  assert(!!highQ, 'High-priority question exists');
  if (!highQ) return;

  const pa = AnswerProcessor.process('', highQ, r);
  assert(pa.status === 'skipped', 'Empty answer classified as skipped');
  assert(pa.briefEntry === null, 'No brief entry for skipped question');

  // Generate updated brief with this skipped question
  highQ.processedAnswer = pa;
  const updated = BriefUpdater.generateUpdated(r, [highQ]);
  assert(/To be confirmed/i.test(updated), 'Unanswered field marked as "To be confirmed" in brief');
});

// ── Test 8: Brief update — confirmed answers incorporated ─────────────────
run('Stage 2 Test 8 — Brief updated correctly with clear answers', () => {
  const r = analyse('Build a food delivery application.');
  const qs = QuestionGenerator.generate(r);

  // Find platform question and answer it clearly
  const platformQ = qs.find(q => /platform/i.test(q.text));
  if (platformQ) {
    platformQ.answer = 'Android and iOS.';
    platformQ.processedAnswer = AnswerProcessor.process('Android and iOS.', platformQ, r);
  }

  const updated = BriefUpdater.generateUpdated(r, qs);
  console.log('  Updated brief snippet:', updated.substring(0, 300));

  assert(/Clarification/i.test(updated), 'Brief marked as Stage 2 revised');
  assert(platformQ ? /android.*ios|ios.*android/i.test(updated) : true, 'Platform answer in brief');
  assert(/\[Clarified\]/i.test(updated), 'Clarification marker present');
});

// ── Test 9: Ambiguous budget answer ──────────────────────────────────────
run('Stage 2 Test 9 — Ambiguous budget answer', () => {
  const r = analyse('Build a mobile app for our restaurant.');
  const qs = QuestionGenerator.generate(r);
  const budgetQ = qs.find(q => /budget/i.test(q.text));
  assert(!!budgetQ, 'Budget question generated');
  if (!budgetQ) return;

  const pa = AnswerProcessor.process('Normal payment options.', budgetQ, r);
  console.log('  Processed:', pa.status, '|', pa.issue?.substring(0,80));
  assert(['ambiguous', 'incomplete'].includes(pa.status), 'Vague budget flagged as ambiguous/incomplete');
});

// ── Test 10: Explicit exclusion in answer ─────────────────────────────────
run('Stage 2 Test 10 — Explicit exclusion in answer', () => {
  const r = analyse('Create a logo and branding materials.');
  const qs = QuestionGenerator.generate(r);
  const brandQ = qs.find(q => /brand guide|guidelines/i.test(q.text));
  assert(!!brandQ, 'Brand guide question generated');
  if (!brandQ) return;

  const pa = AnswerProcessor.process('No, we do not need a brand guide at this stage.', brandQ, r);
  console.log('  Processed:', pa.status, '|', pa.briefEntry?.classification);
  assert(pa.status === 'excluded', 'Explicit "No" classified as excluded');
  assert(pa.briefEntry?.classification === 'excluded', 'Brief entry classification is excluded');
});

// ── Test 11: Question deduplication ───────────────────────────────────────
run('Stage 2 Test 11 — No duplicate questions', () => {
  const r = analyse('Build a five-page portfolio website with a gallery and contact form. Budget is ₹20,000. Deliver by February 15.');
  const qs = QuestionGenerator.generate(r);
  const ids = qs.map(q => q.id);
  const uniqueIds = new Set(ids);
  assert(ids.length === uniqueIds.size, 'No duplicate question IDs');
  // Budget confirmed — no budget question should be generated
  assert(!qs.some(q => /budget/i.test(q.text) && q.sourceType === 'missing'),
    'No budget question when budget already confirmed');
});

// ── Test 12: Long / multi-detail answer ───────────────────────────────────
run('Stage 2 Test 12 — Long answer with multiple details handled', () => {
  const r = analyse('Build a food delivery application.');
  const qs = QuestionGenerator.generate(r);
  const platformQ = qs.find(q => /platform/i.test(q.text));
  if (!platformQ) { assert(false, 'Platform question needed'); return; }

  const longAnswer = 'We need this for both Android and iOS users. The Android version is the priority since most of our users are on Android, but we also need iOS for the premium segment of our market.';
  const pa = AnswerProcessor.process(longAnswer, platformQ, r);
  console.log('  Processed:', pa.status, '|', pa.value);
  assert(pa.status === 'clear', 'Long answer with clear platform info processed as clear');
  assert(/android/i.test(pa.value) && /ios/i.test(pa.value), 'Both platforms extracted from long answer');
});

// ── Summary ────────────────────────────────────────────────────────────────
console.log(`\n${'═'.repeat(60)}`);
console.log(`STAGE 2 RESULTS: ${passed} passed, ${failed} failed out of ${passed + failed} assertions`);
console.log('═'.repeat(60));
if (failed > 0) process.exit(1);
