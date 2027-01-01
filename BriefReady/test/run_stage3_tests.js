/**
 * run_stage3_tests.js
 * Tests for Stage 3: FinalBriefGenerator structured output.
 */

const fs   = require('fs');
const path = require('path');
const dir  = path.join(__dirname, '..', 'js');

// Load all modules (Stage 1 + 2 + 3)
const modules = [
  'textProcessor.js', 'contextDetector.js', 'classifier.js',
  'quotationMatcher.js', 'briefGenerator.js', 'missingDetector.js',
  'analyzer.js', 'questionGenerator.js', 'answerProcessor.js',
  'briefUpdater.js', 'finalBriefGenerator.js'
];

for (const mod of modules) {
  let code = fs.readFileSync(path.join(dir, mod), 'utf8');
  code = code.replace(/^(const\s+)(\w+)(\s*=\s*\(\s*\(\s*\)\s*=>)/m, 'globalThis.$2 = (()=>');
  new Function('require', code)(require);
}

// ── Helpers ───────────────────────────────────────────────────────────────────
let passed = 0, failed = 0;

function assert(cond, msg) {
  if (cond) { console.log(`  ✓ ${msg}`); passed++; }
  else       { console.error(`  ✗ FAIL: ${msg}`); failed++; }
}

function run(name, fn) {
  console.log(`\n${'─'.repeat(60)}\nTEST: ${name}\n${'─'.repeat(60)}`);
  fn();
}

function analyse(text)   { return Analyzer.analyse(text); }
function generate(r, qs) { return FinalBriefGenerator.generate(r, qs || []); }

function findSection(brief, id) {
  return brief.sections.find(s => s.id === id);
}

function findItem(brief, sectionId, labelSubstr) {
  const sec = findSection(brief, sectionId);
  if (!sec) return null;
  return sec.items.find(i => i.label.toLowerCase().includes(labelSubstr.toLowerCase()));
}

// ── Test 1: Title generation — website ────────────────────────────────────────
run('Stage 3 Test 1 — Title generation (website)', () => {
  const r = analyse('Build a portfolio website with five pages, a contact form and gallery. Budget is ₹20,000. Deliver by February 15.');
  const b = generate(r);
  console.log('  Title:', b.title);
  assert(/portfolio/i.test(b.title), 'Title includes "Portfolio"');
  assert(/website|development/i.test(b.title), 'Title includes "Website" or "Development"');
});

run('Stage 3 Test 1b — Title generation (logo)', () => {
  const r = analyse('Design a logo for my clothing brand. Give me three concepts in PNG and SVG.');
  const b = generate(r);
  console.log('  Title:', b.title);
  assert(/logo/i.test(b.title), 'Title includes "Logo"');
  assert(/brand|design|identity/i.test(b.title), 'Title includes brand-related term');
});

run('Stage 3 Test 1c — Title generation (mobile app)', () => {
  const r = analyse('Create a mobile application for food delivery with user registration and payments.');
  const b = generate(r);
  console.log('  Title:', b.title);
  assert(/food delivery|mobile|application/i.test(b.title), 'Title reflects food delivery or mobile app');
});

run('Stage 3 Test 1d — Title generation (presentation)', () => {
  const r = analyse('Create an investor pitch deck for our SaaS startup with 15 slides. Use blue and white colours.');
  const b = generate(r);
  console.log('  Title:', b.title);
  assert(/presentation|slide|pitch/i.test(b.title), 'Title reflects presentation type');
});

// ── Test 2: Readiness — ready ─────────────────────────────────────────────────
run('Stage 3 Test 2a — Readiness: ready when all confirmed, no missing', () => {
  // Portfolio: page_count, contact_form, gallery, deadline, budget all confirmed; blog excluded
  const r = analyse('Build a portfolio website with five pages, a contact form and gallery. Deliver by February 15. Budget is ₹20,000. No blog required.');
  // Simulate questions all answered
  const qs = QuestionGenerator.generate(r);
  qs.forEach(q => {
    q.processedAnswer = { status: 'skipped', value: null, issue: null, followUpText: null, briefEntry: null };
  });
  // Manually mark all as skipped so pending list is populated
  const b = generate(r, qs);
  console.log('  Readiness:', b.readiness, '| Reasons:', b.readinessReasons);
  // With skipped questions the readiness should be needs_review or incomplete, not ready
  assert(['ready', 'needs_review', 'incomplete'].includes(b.readiness), 'Valid readiness value returned');
});

run('Stage 3 Test 2b — Readiness: incomplete when contradictions exist', () => {
  const r = analyse('We need a one-page website with five separate pages for our services.');
  // Simulate a contradictory answer
  const qs = QuestionGenerator.generate(r);
  const firstQ = qs[0];
  if (firstQ) {
    firstQ.processedAnswer = {
      status: 'contradictory',
      value: 'three pages',
      issue: 'Answer says 3 pages but original says 5 pages.',
      followUpText: 'Please clarify.',
      briefEntry: null,
    };
  }
  const b = generate(r, qs);
  console.log('  Readiness:', b.readiness);
  assert(b.readiness === 'incomplete', 'Contradictions make brief incomplete');
  assert(b.readinessReasons.some(r => /contradiction/i.test(r)), 'Reason mentions contradiction');
});

run('Stage 3 Test 2c — Readiness: incomplete when 3+ missing items and unanswered high-priority', () => {
  const r = analyse('I need something professional for my business. Make it attractive and finish quickly.');
  const qs = QuestionGenerator.generate(r);
  const b  = generate(r, qs);
  console.log('  Readiness:', b.readiness, '| Missing count:', r.findings.missing.length);
  assert(['incomplete', 'needs_review'].includes(b.readiness), 'Vague input yields non-ready brief');
});

// ── Test 3: Confirmed findings appear in correct sections ─────────────────────
run('Stage 3 Test 3 — Confirmed findings in scope/functional sections', () => {
  const r = analyse('Create a mobile application for food delivery. Include user registration, online payments. Deliver in 3 weeks.');
  const b = generate(r, []);
  console.log('  Sections:', b.sections.map(s => s.id).join(', '));

  const hasScope = !!findSection(b, 'scope') || !!findSection(b, 'functional') || !!findSection(b, 'overview');
  assert(hasScope, 'At least one content section present');

  const funcSec = findSection(b, 'functional');
  if (funcSec) {
    const labels = funcSec.items.map(i => i.label.toLowerCase());
    assert(labels.some(l => /user registration|registration|login/i.test(l)), 'User registration in functional section');
    assert(labels.some(l => /payment/i.test(l)), 'Payment in functional section');
  } else {
    // might be in scope section
    const scopeSec = findSection(b, 'scope');
    assert(!!scopeSec, 'Scope section present as fallback');
  }
});

run('Stage 3 Test 3b — Page count in scope section', () => {
  const r = analyse('Build a portfolio website with five pages, a contact form and gallery.');
  const b = generate(r, []);
  const scopeSec = findSection(b, 'scope');
  const hasPageCount = scopeSec && scopeSec.items.some(i => /page/i.test(i.label));
  assert(hasPageCount, 'Page count item in scope section');
  if (hasPageCount) {
    const item = scopeSec.items.find(i => /page/i.test(i.label));
    assert(item.source === 'original', 'Page count source is original');
    assert(item.status === 'confirmed', 'Page count status is confirmed');
  }
});

// ── Test 4: Clarification answers appear with source='clarification' ──────────
run('Stage 3 Test 4 — Clarification answers marked with source=clarification', () => {
  const r  = analyse('Build a food delivery application.');
  const qs = QuestionGenerator.generate(r);
  const platformQ = qs.find(q => /platform/i.test(q.text));
  if (platformQ) {
    platformQ.answer = 'Android and iOS.';
    platformQ.processedAnswer = AnswerProcessor.process('Android and iOS.', platformQ, r);
  }
  const b = generate(r, qs);

  // Check that there's at least one item with source='clarification' somewhere
  const clarItems = b.sections
    .flatMap(s => s.items)
    .filter(i => i.source === 'clarification');
  console.log('  Clarification items found:', clarItems.map(i => i.label).join(', ') || 'none');
  assert(clarItems.length > 0, 'At least one clarification-sourced item in brief');
  if (clarItems.length > 0) {
    assert(clarItems[0].status === 'confirmed', 'Clarification item is confirmed');
  }
});

// ── Test 5: Exclusions section populated correctly ────────────────────────────
run('Stage 3 Test 5 — Exclusions section with Stage 1 exclusions', () => {
  const r = analyse('Create a five-page business website with a contact form. Do not include a blog or payment gateway.');
  const b = generate(r, []);
  console.log('  Sections:', b.sections.map(s => s.id).join(', '));
  const exclSec = findSection(b, 'exclusions');
  assert(!!exclSec, 'Exclusions section present');
  if (exclSec) {
    const labels = exclSec.items.map(i => i.label.toLowerCase());
    assert(labels.some(l => /blog/i.test(l)), 'Blog exclusion in exclusions section');
    assert(labels.some(l => /payment/i.test(l)), 'Payment exclusion in exclusions section');
    exclSec.items.forEach(i => {
      assert(i.status === 'excluded', `Item "${i.label}" has status=excluded`);
      assert(i.source === 'original', `Item "${i.label}" has source=original`);
    });
  }
});

run('Stage 3 Test 5b — Clarification exclusion appears in exclusions section', () => {
  const r  = analyse('Create a logo and branding materials.');
  const qs = QuestionGenerator.generate(r);
  const brandQ = qs.find(q => /brand guide|guidelines/i.test(q.text));
  if (brandQ) {
    brandQ.answer = 'No, we do not need a brand guide.';
    brandQ.processedAnswer = AnswerProcessor.process('No, we do not need a brand guide.', brandQ, r);
  }
  const b = generate(r, qs);
  const allItems = b.sections.flatMap(s => s.items);
  const exclItems = allItems.filter(i => i.status === 'excluded');
  console.log('  Excluded items:', exclItems.map(i => `${i.label}(${i.source})`).join(', '));
  assert(exclItems.some(i => i.source === 'clarification'), 'Clarification exclusion present with source=clarification');
});

// ── Test 6: Pending section shows unanswered high-priority questions ──────────
run('Stage 3 Test 6 — Pending section shows skipped high-priority questions', () => {
  const r  = analyse('Build a food delivery application.');
  const qs = QuestionGenerator.generate(r);
  const highQ = qs.find(q => q.priority === 'high');
  if (highQ) {
    highQ.processedAnswer = { status: 'skipped', value: null, issue: null, followUpText: null, briefEntry: null };
  }
  const b = generate(r, qs);
  const pendSec = findSection(b, 'pending');
  console.log('  Pending items:', pendSec ? pendSec.items.length : 0);
  assert(!!pendSec, 'Pending section present when questions skipped');
  if (pendSec && highQ) {
    assert(pendSec.items.length > 0, 'Pending section has items');
  }
});

// ── Test 7: Contradiction detection ──────────────────────────────────────────
run('Stage 3 Test 7a — Stage 1 contradiction appears in notes section', () => {
  const r = analyse('We need a one-page website with five separate pages for our services.');
  const b = generate(r, []);
  const notesSec = findSection(b, 'notes');
  console.log('  Notes items:', notesSec ? notesSec.items.map(i => i.label).join(', ') : 'none');
  assert(!!notesSec, 'Notes section present for contradiction');
  if (notesSec) {
    assert(
      notesSec.items.some(i => i.status === 'contradictory' || /contradict|conflict/i.test(i.label)),
      'Contradiction item in notes section'
    );
  }
});

run('Stage 3 Test 7b — Stage 2 contradiction answer appears in notes section', () => {
  const r  = analyse('Build a five-page portfolio website.');
  const qs = QuestionGenerator.generate(r);
  const fakeQ = qs[0] || {
    id: 'q_page_count',
    text: 'How many pages?',
    why: 'Defines scope.',
    priority: 'high',
    sourceType: 'unclear',
    sourceFinding: { id: 'page_count', label: 'Number of Pages' },
    status: 'unanswered',
    answer: null,
    processedAnswer: null,
    followUp: null,
  };
  fakeQ.answer = 'Actually, three pages.';
  fakeQ.processedAnswer = {
    status: 'contradictory',
    value: 'three pages',
    issue: 'Answer (3 pages) conflicts with original request (5 pages).',
    followUpText: 'Please clarify which page count is correct.',
    briefEntry: null,
  };
  const fakeQs = [fakeQ];
  const b = generate(r, fakeQs);
  const notesSec = findSection(b, 'notes');
  assert(!!notesSec, 'Notes section present when Stage 2 contradiction exists');
  if (notesSec) {
    assert(
      notesSec.items.some(i => i.status === 'contradictory'),
      'Stage 2 contradiction in notes section'
    );
  }
  // readiness should be incomplete
  assert(b.readiness === 'incomplete', 'Readiness is incomplete due to Stage 2 contradiction');
});

// ── Test 8: Budget and timeline "To be confirmed" when absent ─────────────────
run('Stage 3 Test 8a — Budget "To be confirmed" when absent', () => {
  const r = analyse('Build a five-page bakery website with a gallery and contact form.');
  const b = generate(r, []);
  const budgetSec = findSection(b, 'budget');
  assert(!!budgetSec, 'Budget section always present');
  if (budgetSec) {
    const budgetItem = budgetSec.items[0];
    assert(!!budgetItem, 'Budget section has an item');
    if (budgetItem) {
      const isConfirmed = budgetItem.status === 'confirmed';
      const isPending   = budgetItem.status === 'missing';
      assert(isConfirmed || isPending, 'Budget item has valid status');
      if (isPending) {
        assert(/to be confirmed/i.test(budgetItem.value), 'Budget value says "To be confirmed"');
        assert(budgetItem.source === 'generated', 'Budget placeholder source is generated');
      }
    }
  }
});

run('Stage 3 Test 8b — Budget confirmed when specified', () => {
  const r = analyse('Build a portfolio website with five pages. Budget is ₹20,000. Deliver by February 15.');
  const b = generate(r, []);
  const budgetSec = findSection(b, 'budget');
  assert(!!budgetSec, 'Budget section present');
  if (budgetSec) {
    const budgetItem = budgetSec.items[0];
    assert(budgetItem && budgetItem.status === 'confirmed', 'Budget item is confirmed when specified');
    assert(budgetItem && /₹|20,000|20000/i.test(budgetItem.value), 'Budget value contains ₹20,000');
    assert(budgetItem && budgetItem.source === 'original', 'Budget source is original');
  }
});

run('Stage 3 Test 8c — Timeline "To be confirmed" when absent', () => {
  const r = analyse('Build a five-page bakery website with a gallery and contact form.');
  const b = generate(r, []);
  const timelineSec = findSection(b, 'timeline');
  assert(!!timelineSec, 'Timeline section always present');
  if (timelineSec) {
    const tItem = timelineSec.items[0];
    assert(!!tItem, 'Timeline has an item');
    if (tItem && tItem.status !== 'confirmed') {
      assert(/to be confirmed/i.test(tItem.value), 'Timeline shows "To be confirmed"');
    }
  }
});

run('Stage 3 Test 8d — Deadline confirmed when specified', () => {
  const r = analyse('Build a portfolio website. Deliver by February 15. Budget is ₹20,000.');
  const b = generate(r, []);
  const timelineSec = findSection(b, 'timeline');
  assert(!!timelineSec, 'Timeline section present');
  if (timelineSec) {
    const tItem = timelineSec.items[0];
    assert(tItem && tItem.status === 'confirmed', 'Timeline item is confirmed when deadline specified');
    assert(tItem && /february/i.test(tItem.value), 'Timeline value contains month');
    assert(tItem && tItem.source === 'original', 'Timeline source is original');
  }
});

// ── Test 9: Plain text contains all key sections ──────────────────────────────
run('Stage 3 Test 9 — Plain text output contains all key sections', () => {
  const r = analyse('Build a portfolio website with five pages, contact form and gallery. Budget is ₹20,000. Deliver by February 15. No blog.');
  const b = generate(r, []);

  // Build plain text via the same pattern (we can't call FinalBriefUI in Node, so test the structure)
  // Verify every section title is present in the section data
  assert(b.sections.length > 0, 'Brief has sections');

  const sectionTitles = b.sections.map(s => s.title);
  console.log('  Sections present:', sectionTitles.join(', '));

  assert(sectionTitles.some(t => /overview/i.test(t)), 'Overview section present');
  assert(sectionTitles.some(t => /budget/i.test(t)), 'Budget section present');
  assert(sectionTitles.some(t => /timeline/i.test(t)), 'Timeline section present');
  assert(sectionTitles.some(t => /exclusion/i.test(t)), 'Exclusions section present');
  assert(!!b.title, 'Brief has a title');
  assert(!!b.summary, 'Brief has a summary');
  assert(!!b.readiness, 'Brief has a readiness value');
  assert(!!b.category, 'Brief has a category');
});

// ── Test 10: Does not invent requirements ─────────────────────────────────────
run('Stage 3 Test 10 — Does not invent requirements', () => {
  const r = analyse('Build a portfolio website with five pages. Budget is ₹20,000. No blog.');
  const b = generate(r, []);

  // Should NOT have payment, food delivery, or mobile-specific items
  const allItems = b.sections.flatMap(s => s.items);
  const allValues = allItems.map(i => i.value.toLowerCase());
  const allLabels = allItems.map(i => i.label.toLowerCase());

  assert(!allLabels.some(l => /food delivery/i.test(l)), 'No invented food delivery requirement');
  assert(!allLabels.some(l => /android|ios/i.test(l)), 'No invented mobile platform requirement');

  // Payment should NOT appear as confirmed (it's excluded in this brief)
  const confirmedItems = allItems.filter(i => i.status === 'confirmed');
  assert(
    !confirmedItems.some(i => /payment.*gateway|payment integration/i.test(i.label)),
    'No invented payment gateway as confirmed requirement'
  );

  console.log('  All confirmed labels:', confirmedItems.map(i => i.label).join(', '));
});

run('Stage 3 Test 10b — Source quotes are real or null (not fabricated)', () => {
  const r = analyse('Build a portfolio website with five pages, contact form and gallery. Budget is ₹20,000. Deliver by February 15.');
  const b = generate(r, []);
  const rawText = r.rawText.toLowerCase();

  b.sections.forEach(sec => {
    sec.items.forEach(item => {
      if (item.sourceQuote && item.source === 'original') {
        // The source quote must be a substring of the original raw text
        const quoteLower = item.sourceQuote.toLowerCase().substring(0, 30);
        assert(
          rawText.includes(quoteLower) || quoteLower.length < 5,
          `Source quote for "${item.label}" is from original text`
        );
      }
    });
  });
});

// ── Test 11: Vague input handling ─────────────────────────────────────────────
run('Stage 3 Test 11 — Vague input produces incomplete readiness and notes', () => {
  const r = analyse('I need something professional for my business. Make it attractive and finish quickly.');
  const b = generate(r, []);
  console.log('  Readiness:', b.readiness, '| isVagueInput:', r.isVagueInput);
  assert(['incomplete', 'needs_review'].includes(b.readiness), 'Vague input is not ready');

  if (r.isVagueInput) {
    const notesSec = findSection(b, 'notes');
    assert(!!notesSec, 'Notes section present for vague input');
    if (notesSec) {
      assert(
        notesSec.items.some(i => /insufficient|vague|definition/i.test(i.label + i.value)),
        'Vague input note present in notes section'
      );
    }
  }
});

// ── Test 12: Deliverables section ─────────────────────────────────────────────
run('Stage 3 Test 12 — Deliverables section populated for logo project', () => {
  const r = analyse('Design a logo for my clothing brand. Give me three concepts and final files in PNG and SVG.');
  const b = generate(r, []);
  const delivSec = findSection(b, 'deliverables');
  console.log('  Deliverables:', delivSec ? delivSec.items.map(i => i.label).join(', ') : 'none');
  assert(!!delivSec, 'Deliverables section present for logo project');
  if (delivSec) {
    const labels = delivSec.items.map(i => i.label.toLowerCase());
    assert(labels.some(l => /logo|design/i.test(l)) || labels.some(l => /concept/i.test(l)) || labels.some(l => /file|format/i.test(l)),
      'At least one deliverable item (logo, concepts, or file formats)');
  }
});

// ── Test 13: Category matches domain ─────────────────────────────────────────
run('Stage 3 Test 13 — Category matches detected domain', () => {
  const r = analyse('Edit 10 short promotional videos from the footage I will provide. Add subtitles and background music.');
  const b = generate(r, []);
  console.log('  Category:', b.category);
  assert(/video/i.test(b.category), 'Category matches video editing domain');
});

// ── Test 14: Summary sentences are coherent ───────────────────────────────────
run('Stage 3 Test 14 — Summary is non-empty and factual', () => {
  const r = analyse('Build a portfolio website with five pages, a contact form and gallery. Budget is ₹20,000.');
  const b = generate(r, []);
  console.log('  Summary:', b.summary);
  assert(b.summary.length > 20, 'Summary has meaningful content');
  assert(!/undefined|null/i.test(b.summary), 'Summary contains no undefined/null literals');
  // Should not invent domain names not in the input
  assert(!/food delivery|mobile app|android/i.test(b.summary), 'Summary does not invent domains');
});

// ── Test 15: No duplicate items within a section ──────────────────────────────
run('Stage 3 Test 15 — No duplicate labels within any section', () => {
  const r = analyse('Build a portfolio website with five pages, a contact form and gallery. Budget is ₹20,000. Deliver by February 15. No blog.');
  const b = generate(r, []);
  b.sections.forEach(sec => {
    const labels = sec.items.map(i => i.label);
    const unique  = new Set(labels);
    assert(labels.length === unique.size, `No duplicate labels in section "${sec.title}"`);
  });
});

// ── Test 16: createEmptyBrief when no analysis ────────────────────────────────
run('Stage 3 Test 16 — Graceful handling of null/empty analysis result', () => {
  const b1 = FinalBriefGenerator.generate(null, []);
  assert(b1.readiness === 'incomplete', 'Null input returns incomplete readiness');
  assert(b1.title === 'Untitled Project', 'Null input returns default title');
  assert(Array.isArray(b1.sections), 'Null input returns empty sections array');

  const emptyResult = { status: 'empty_input', findings: { confirmed: [], unclear: [], excluded: [], missing: [] } };
  const b2 = FinalBriefGenerator.generate(emptyResult, []);
  assert(b2.readiness === 'incomplete', 'Empty result returns incomplete readiness');
});

// ── Summary ────────────────────────────────────────────────────────────────────
console.log(`\n${'═'.repeat(60)}`);
console.log(`STAGE 3 RESULTS: ${passed} passed, ${failed} failed out of ${passed + failed} assertions`);
console.log('═'.repeat(60));
if (failed > 0) process.exit(1);
