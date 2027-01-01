/**
 * run_tests.js
 * Automated test runner for BriefReady analysis engine.
 * Runs in Node.js by stitching together all modules (browser IIFEs).
 */

// ── Load modules in dependency order ────────────────────────────
const fs = require('fs');
const path = require('path');

const moduleDir = path.join(__dirname, '..', 'js');

// Modules use `const X = (() => {...})()` at file scope.
// We must inject them into globalThis so later modules can reference earlier ones.
const modules = [
  'textProcessor.js',
  'contextDetector.js',
  'classifier.js',
  'quotationMatcher.js',
  'briefGenerator.js',
  'missingDetector.js',
  'analyzer.js',
];

for (const mod of modules) {
  let code = fs.readFileSync(path.join(moduleDir, mod), 'utf8');
  // Replace `const X = ` at file top level with `globalThis.X = `
  // so the IIFE result is accessible globally
  code = code.replace(/^(const\s+)(\w+)(\s*=\s*\(\s*\(\s*\)\s*=>)/m, 'globalThis.$2 = (()=>');
  // eslint-disable-next-line no-eval
  const fn = new Function('require', code);
  fn(require);
}

// ── Test helpers ─────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passed++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failed++;
  }
}

function hasLabel(findings, labelSubstring) {
  return findings.some(f =>
    (f.label || '').toLowerCase().includes(labelSubstring.toLowerCase())
  );
}

function hasId(findings, id) {
  return findings.some(f => f.id === id);
}

function run(testName, fn) {
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`TEST: ${testName}`);
  console.log('─'.repeat(60));
  fn();
}

// ── Test 1: Bakery Website ────────────────────────────────────────
run('Test 1 — Bakery Website', () => {
  const text = `We need a modern website for our bakery quickly, with a contact form. Maybe online booking too.`;
  const r = Analyzer.analyse(text);
  const { confirmed, unclear, missing, excluded } = r.findings;

  console.log('  Domain:', r.domain.primary ? r.domain.primary.label : 'none');
  console.log('  Confirmed:', confirmed.map(f=>f.label).join(', '));
  console.log('  Unclear:', unclear.map(f=>f.label).join(', '));
  console.log('  Missing:', missing.map(f=>f.label).join(', '));

  assert(r.domain.primary && r.domain.primary.id === 'website', 'Domain: website detected');
  assert(hasId(confirmed, 'industry_website') || hasId(confirmed, 'project_type'), 'Bakery website confirmed');
  assert(hasId(confirmed, 'contact_form'), 'Contact form confirmed');
  assert(hasId(unclear, 'design_style') || hasId(unclear, 'online_booking'), 'Modern design or online booking is unclear');
  assert(hasId(unclear, 'online_booking') || unclear.some(f => /booking/i.test(f.label)), 'Online booking flagged as unclear');
  assert(missing.some(f => /deadline|timeline/i.test(f.label)), 'Deadline flagged as missing');
});

// ── Test 2: Portfolio Website ─────────────────────────────────────
run('Test 2 — Portfolio Website', () => {
  const text = `Build a portfolio website with five pages, a contact form and gallery. Deliver by February 15. Budget is ₹20,000. No blog required.`;
  const r = Analyzer.analyse(text);
  const { confirmed, unclear, missing, excluded } = r.findings;

  console.log('  Domain:', r.domain.primary ? r.domain.primary.label : 'none');
  console.log('  Confirmed:', confirmed.map(f=>f.label).join(', '));
  console.log('  Excluded:', excluded.map(f=>f.label).join(', '));

  assert(hasId(confirmed, 'portfolio_website') || hasId(confirmed, 'project_type'), 'Portfolio website confirmed');
  assert(hasId(confirmed, 'page_count'), 'Five pages confirmed');
  assert(hasId(confirmed, 'contact_form'), 'Contact form confirmed');
  assert(hasId(confirmed, 'gallery'), 'Gallery confirmed');
  assert(hasId(confirmed, 'deadline'), 'Deadline confirmed');
  assert(hasId(confirmed, 'budget'), 'Budget confirmed');
  assert(excluded.some(f => /blog/i.test(f.label)), 'Blog excluded');
});

// ── Test 3: Food Delivery App ─────────────────────────────────────
run('Test 3 — Food Delivery App', () => {
  const text = `Create a mobile application for food delivery. Include user registration, restaurant listings, cart and online payments. The design should be simple.`;
  const r = Analyzer.analyse(text);
  const { confirmed, unclear, missing } = r.findings;

  console.log('  Domain:', r.domain.primary ? r.domain.primary.label : 'none');
  console.log('  Confirmed:', confirmed.map(f=>f.label).join(', '));
  console.log('  Unclear:', unclear.map(f=>f.label).join(', '));

  assert(r.domain.primary && r.domain.primary.id === 'mobile_app', 'Domain: mobile app detected');
  assert(hasId(confirmed, 'food_delivery') || hasId(confirmed, 'project_type'), 'Food delivery app confirmed');
  assert(hasId(confirmed, 'user_registration'), 'User registration confirmed');
  assert(hasId(confirmed, 'restaurant_listings'), 'Restaurant listings confirmed');
  assert(hasId(confirmed, 'shopping_cart'), 'Cart confirmed');
  assert(hasId(confirmed, 'payment'), 'Online payments confirmed');
  assert(hasId(unclear, 'design_style') || unclear.some(f=>/simple/i.test(f.label)), 'Simple design flagged as unclear');
  assert(missing.some(f => /deadline|timeline/i.test(f.label)), 'Deadline flagged as missing');
});

// ── Test 4: Logo Design ───────────────────────────────────────────
run('Test 4 — Logo Design', () => {
  const text = `Design a logo for my clothing brand. I prefer something minimal and premium. Give me three concepts and final files in PNG and SVG. I might need a brand guide later.`;
  const r = Analyzer.analyse(text);
  const { confirmed, unclear, missing } = r.findings;

  console.log('  Domain:', r.domain.primary ? r.domain.primary.label : 'none');
  console.log('  Confirmed:', confirmed.map(f=>f.label).join(', '));
  console.log('  Unclear:', unclear.map(f=>f.label).join(', '));

  assert(r.domain.primary && r.domain.primary.id === 'logo_branding', 'Domain: logo/branding detected');
  assert(hasId(confirmed, 'logo_design') || hasId(confirmed, 'project_type'), 'Logo design confirmed');
  assert(hasId(confirmed, 'design_concepts'), 'Three concepts confirmed');
  assert(hasId(confirmed, 'file_formats'), 'PNG and SVG formats confirmed');
  assert(
    hasId(unclear, 'design_style') || hasId(unclear, 'brand_guide') ||
    unclear.some(f => /minimal|premium|brand guide/i.test(f.label)),
    'Minimal/premium style or brand guide flagged as unclear'
  );
});

// ── Test 5: Video Editing ─────────────────────────────────────────
run('Test 5 — Video Editing', () => {
  const text = `Edit 10 short promotional videos from the footage I will provide. Each video should be around 30 seconds. Add subtitles and background music. We need them soon.`;
  const r = Analyzer.analyse(text);
  const { confirmed, unclear, missing } = r.findings;

  console.log('  Domain:', r.domain.primary ? r.domain.primary.label : 'none');
  console.log('  Confirmed:', confirmed.map(f=>f.label).join(', '));
  console.log('  Unclear:', unclear.map(f=>f.label).join(', '));

  assert(r.domain.primary && r.domain.primary.id === 'video_editing', 'Domain: video editing detected');
  assert(hasId(confirmed, 'video_count'), 'Ten videos confirmed');
  assert(hasId(confirmed, 'source_footage'), 'Source footage provided by client confirmed');
  assert(hasId(confirmed, 'video_duration'), 'Video duration confirmed');
  assert(hasId(confirmed, 'subtitles'), 'Subtitles confirmed');
  assert(hasId(confirmed, 'background_music'), 'Background music confirmed');
  assert(
    missing.some(f => /deadline|timeline/i.test(f.label)) ||
    unclear.some(f => /deadline|soon|timeline/i.test(f.label)),
    'Vague deadline flagged'
  );
});

// ── Test 6: Negation ──────────────────────────────────────────────
run('Test 6 — Negation / Exclusions', () => {
  const text = `Create a five-page business website with a contact form. Do not include a blog or payment gateway.`;
  const r = Analyzer.analyse(text);
  const { confirmed, excluded } = r.findings;

  console.log('  Confirmed:', confirmed.map(f=>f.label).join(', '));
  console.log('  Excluded:', excluded.map(f=>f.label).join(', '));

  assert(hasId(confirmed, 'page_count'), 'Five pages confirmed');
  assert(hasId(confirmed, 'contact_form'), 'Contact form confirmed');
  assert(excluded.some(f => /blog/i.test(f.label)), 'Blog excluded');
  assert(excluded.some(f => /payment/i.test(f.label)), 'Payment gateway excluded');
});

// ── Test 7: Contradiction ─────────────────────────────────────────
run('Test 7 — Contradiction', () => {
  const text = `We need a one-page website with five separate pages for our services.`;
  const r = Analyzer.analyse(text);
  const { unclear } = r.findings;

  console.log('  Unclear:', unclear.map(f=>f.label).join(', '));

  assert(
    unclear.some(f => /page|conflict|contradict/i.test(f.label) || f.type === 'contradiction'),
    'Page count contradiction flagged as unclear'
  );
  // Verify quotations preserved
  const contradiction = unclear.find(f => f.type === 'contradiction' || /contradict|conflict|page/i.test(f.label));
  assert(
    contradiction && (contradiction.quotations && contradiction.quotations.length > 0 || contradiction.text),
    'Source text preserved for contradiction'
  );
});

// ── Test 8: Vague Input ───────────────────────────────────────────
run('Test 8 — Vague Input', () => {
  const text = `I need something professional for my business. Make it attractive and finish quickly.`;
  const r = Analyzer.analyse(text);
  const { confirmed, unclear, missing } = r.findings;

  console.log('  isVagueInput:', r.isVagueInput);
  console.log('  Domain:', r.domain.primary ? r.domain.primary.label : 'none (correct)');
  console.log('  Confirmed:', confirmed.map(f=>f.label).join(', ') || '(none)');
  console.log('  Unclear:', unclear.map(f=>f.label).join(', '));

  assert(r.isVagueInput === true, 'Input flagged as vague');
  assert(!r.domain.primary || confirmed.length < 3, 'No specific project type invented');
  assert(unclear.length > 0 || missing.length > 0, 'Vague items flagged for clarification');
  // Must NOT confirm a specific project type
  assert(
    !hasId(confirmed, 'website') && !hasId(confirmed, 'mobile_app'),
    'No website or mobile app invented'
  );
});

// ── Custom Test 9: Data Analysis ──────────────────────────────────
run('Custom Test 9 — Data Analysis', () => {
  const text = `We need a data analysis report on our sales performance for the last 12 months. The data is in Excel. We want charts showing monthly trends and a summary of the top 5 products. Deliver by end of next week.`;
  const r = Analyzer.analyse(text);
  const { confirmed, missing } = r.findings;

  console.log('  Domain:', r.domain.primary ? r.domain.primary.label : 'none');
  console.log('  Confirmed:', confirmed.map(f=>f.label).join(', '));

  assert(r.domain.primary && r.domain.primary.id === 'data_analysis', 'Domain: data analysis detected');
  assert(hasId(confirmed, 'data_visualisation') || confirmed.some(f=>/chart|visual/i.test(f.label)), 'Charts/visualisation confirmed');
  assert(hasId(confirmed, 'deadline'), 'Deadline confirmed');
});

// ── Custom Test 10: Pitch Deck ────────────────────────────────────
run('Custom Test 10 — Pitch Deck', () => {
  const text = `Create an investor pitch deck for our SaaS startup. We need around 15 slides covering the problem, solution, market size, business model and team. Use our brand colours (blue and white). Keep it clean and professional.`;
  const r = Analyzer.analyse(text);
  const { confirmed, unclear } = r.findings;

  console.log('  Domain:', r.domain.primary ? r.domain.primary.label : 'none');
  console.log('  Confirmed:', confirmed.map(f=>f.label).join(', '));
  console.log('  Unclear:', unclear.map(f=>f.label).join(', '));

  assert(r.domain.primary && r.domain.primary.id === 'presentation', 'Domain: presentation detected');
  assert(hasId(confirmed, 'slide_deck') || hasId(confirmed, 'project_type'), 'Pitch deck confirmed');
  assert(
    hasId(unclear, 'design_style') || unclear.some(f => /clean|professional/i.test(f.label)),
    'Vague style descriptors flagged'
  );
});

// ── Custom Test 11: Digital Marketing ────────────────────────────
run('Custom Test 11 — Digital Marketing', () => {
  const text = `Run a digital marketing campaign for our new product launch. We need Facebook and Instagram ads. Our target audience is women aged 25-45. Budget for ads is $2,000. Campaign should run for 30 days.`;
  const r = Analyzer.analyse(text);
  const { confirmed, missing } = r.findings;

  console.log('  Domain:', r.domain.primary ? r.domain.primary.label : 'none');
  console.log('  Confirmed:', confirmed.map(f=>f.label).join(', '));

  assert(r.domain.primary && r.domain.primary.id === 'digital_marketing', 'Domain: digital marketing detected');
  assert(hasId(confirmed, 'budget'), 'Budget confirmed');
});

// ── Summary ───────────────────────────────────────────────────────
console.log(`\n${'═'.repeat(60)}`);
console.log(`RESULTS: ${passed} passed, ${failed} failed out of ${passed + failed} assertions`);
console.log('═'.repeat(60));

if (failed > 0) {
  process.exit(1);
}
