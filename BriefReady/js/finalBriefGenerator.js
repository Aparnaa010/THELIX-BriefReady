/**
 * finalBriefGenerator.js
 * Generates the structured data object driving the Stage 3 Final Brief document.
 * Never invents requirements. Uses only facts from Stage 1 + Stage 2 data.
 *
 * Returns:
 * {
 *   title, category, summary, readiness, readinessReasons,
 *   sections: [{ id, title, items: [{ id, label, value, source, sourceQuote, status, priority }] }]
 * }
 */

const FinalBriefGenerator = (() => {

  // ---------------------------------------------------------------------------
  // ID sets for categorising findings
  // ---------------------------------------------------------------------------
  const FUNCTIONAL_IDS = new Set([
    'contact_form', 'gallery', 'online_booking', 'payment', 'user_registration',
    'restaurant_listings', 'shopping_cart', 'push_notifications',
    'social_media_integration', 'newsletter', 'multilingual', 'ecommerce_store',
    'seo', 'cms', 'analytics', 'maintenance', 'training',
    'subtitles', 'background_music', 'data_visualisation', 'food_delivery',
    'blog', 'testimonials'
  ]);

  const DELIVERABLE_IDS = new Set([
    'logo_design', 'design_concepts', 'file_formats', 'video_count',
    'video_duration', 'slide_deck', 'brand_guide', 'revisions'
  ]);

  const DESIGN_IDS = new Set([
    'design_style', 'colour_scheme', 'responsive_design', 'platform'
  ]);

  const SCOPE_IDS = new Set([
    'project_type', 'page_count', 'industry_website', 'portfolio_website',
    'business_website', 'source_footage', 'content_writing',
    'slide_deck'
  ]);

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  function generate(analysisResult, questions) {
    if (!analysisResult || analysisResult.status !== 'success') {
      return createEmptyBrief();
    }

    const { findings, domain, context, rawText } = analysisResult;
    const { confirmed, unclear, excluded, missing } = findings;
    const qs = questions || [];

    // --- Build merged data sets ---
    const clarifiedItems = qs
      .filter(q => q.processedAnswer && q.processedAnswer.status === 'clear' && q.processedAnswer.briefEntry)
      .map(q => ({ question: q, entry: q.processedAnswer.briefEntry }));

    const clarifiedExclusions = qs
      .filter(q => q.processedAnswer && q.processedAnswer.status === 'excluded' && q.processedAnswer.briefEntry)
      .map(q => q.processedAnswer.briefEntry);

    const contradictions = qs
      .filter(q => q.processedAnswer && q.processedAnswer.status === 'contradictory');

    const pendingQuestions = qs
      .filter(q => !q.processedAnswer || ['skipped', 'incomplete', 'ambiguous'].includes(q.processedAnswer.status));

    // --- Build top-level fields ---
    const title    = buildTitle(confirmed, domain);
    const category = domain.primary ? domain.primary.label : 'General Project';
    const summary  = buildSummary(confirmed, clarifiedItems, domain, rawText);
    const { readiness, readinessReasons } = computeReadiness(confirmed, unclear, missing, pendingQuestions, contradictions);

    // --- Sections ---
    const sections = [];

    const overviewItems = buildOverviewItems(confirmed, clarifiedItems, domain, rawText, category);
    if (overviewItems.length) sections.push({ id: 'overview',         title: 'Project Overview',                items: overviewItems });

    const scopeItems = buildScopeItems(confirmed, clarifiedItems);
    if (scopeItems.length) sections.push({ id: 'scope',              title: 'Project Scope',                   items: scopeItems });

    const funcItems = buildFunctionalItems(confirmed, clarifiedItems, domain);
    if (funcItems.length) sections.push({ id: 'functional',          title: 'Functional Requirements',         items: funcItems });

    const designItems = buildDesignItems(confirmed, clarifiedItems);
    if (designItems.length) sections.push({ id: 'design',            title: 'Design & Technical Requirements', items: designItems });

    const deliverableItems = buildDeliverableItems(confirmed, clarifiedItems);
    if (deliverableItems.length) sections.push({ id: 'deliverables', title: 'Deliverables',                   items: deliverableItems });

    // Timeline and Budget always present
    sections.push({ id: 'timeline', title: 'Timeline', items: buildTimelineItems(confirmed, clarifiedItems, context) });
    sections.push({ id: 'budget',   title: 'Budget',   items: buildBudgetItems(confirmed, clarifiedItems, context) });

    const respItems = buildResponsibilityItems(confirmed, clarifiedItems);
    if (respItems.length) sections.push({ id: 'responsibilities', title: 'Client Responsibilities', items: respItems });

    const excItems = buildExclusionItems(excluded, clarifiedExclusions);
    if (excItems.length) sections.push({ id: 'exclusions', title: 'Explicit Exclusions', items: excItems });

    const pendingItems = buildPendingItems(unclear, missing, pendingQuestions, qs);
    if (pendingItems.length) sections.push({ id: 'pending', title: 'Pending Clarifications', items: pendingItems });

    const noteItems = buildNoteItems(contradictions, analysisResult.isVagueInput, unclear);
    if (noteItems.length) sections.push({ id: 'notes', title: 'Notes & Dependencies', items: noteItems });

    return { title, category, summary, readiness, readinessReasons, sections };
  }

  // ---------------------------------------------------------------------------
  // Builder functions
  // ---------------------------------------------------------------------------

  function buildTitle(confirmed, domain) {
    // Specific known project types
    if (confirmed.some(f => f.id === 'industry_website')) {
      const f = confirmed.find(f => f.id === 'industry_website');
      return (f.detail || 'Industry Website') + ' Development';
    }
    if (confirmed.some(f => f.id === 'portfolio_website')) return 'Portfolio Website Development';
    if (confirmed.some(f => f.id === 'business_website'))  return 'Business Website Development';
    if (confirmed.some(f => f.id === 'food_delivery'))     return 'Food Delivery Application Development';
    if (confirmed.some(f => f.id === 'logo_design'))       return 'Logo & Brand Identity Design';
    if (confirmed.some(f => f.id === 'slide_deck'))        return 'Presentation Design';
    if (confirmed.some(f => f.id === 'ecommerce_store'))   return 'E-Commerce Store Development';

    // Project type finding detail
    const pt = confirmed.find(f => f.id === 'project_type');
    if (pt && pt.detail) return pt.detail + ' Project';

    // Domain fallback
    if (domain.primary) return domain.primary.label + ' Project';
    return 'Freelance Project';
  }

  function buildSummary(confirmed, clarifiedItems, domain, rawText) {
    const category = domain.primary ? domain.primary.label : 'project';

    // Sentence 1: project type
    let s1 = `This project involves delivering a ${category.toLowerCase()} for the client.`;

    // Sentence 2: confirmed scope size
    const cCount = confirmed.filter(f => f.id !== 'project_type').length;
    let s2 = '';
    if (cCount > 0) {
      s2 = `The confirmed scope includes ${cCount} identified requirement${cCount !== 1 ? 's' : ''} from the original request.`;
    }

    // Sentence 3: clarification additions
    let s3 = '';
    if (clarifiedItems.length > 0) {
      s3 = `${clarifiedItems.length} additional detail${clarifiedItems.length !== 1 ? 's were' : ' was'} established through the clarification stage.`;
    }

    return [s1, s2, s3].filter(Boolean).join(' ');
  }

  function computeReadiness(confirmed, unclear, missing, pendingQuestions, contradictions) {
    const reasons = [];
    const highPendingCount = pendingQuestions.filter(q => q.priority === 'high').length;

    if (contradictions.length > 0) {
      reasons.push(`${contradictions.length} unresolved contradiction${contradictions.length !== 1 ? 's' : ''} in the answers.`);
    }
    if (highPendingCount > 0) {
      reasons.push(`${highPendingCount} high-priority question${highPendingCount !== 1 ? 's' : ''} still unanswered.`);
    }
    if (missing.length >= 3) {
      reasons.push(`${missing.length} missing information items not yet addressed.`);
    }

    if (reasons.length > 0) {
      return { readiness: 'incomplete', readinessReasons: reasons };
    }

    if (unclear.length === 0 && missing.length === 0 && pendingQuestions.length === 0 && contradictions.length === 0) {
      return { readiness: 'ready', readinessReasons: ['All requirements confirmed and clarified.'] };
    }

    // Needs review
    const reviewReasons = [];
    if (unclear.length > 0)          reviewReasons.push(`${unclear.length} unclear requirement${unclear.length !== 1 ? 's' : ''} remain.`);
    if (missing.length > 0)          reviewReasons.push(`${missing.length} missing item${missing.length !== 1 ? 's' : ''} not yet addressed.`);
    if (pendingQuestions.length > 0) reviewReasons.push(`${pendingQuestions.length} question${pendingQuestions.length !== 1 ? 's' : ''} skipped or incomplete.`);
    return { readiness: 'needs_review', readinessReasons: reviewReasons };
  }

  function buildOverviewItems(confirmed, clarifiedItems, domain, rawText, category) {
    const items = [];
    const id_counter = { n: 0 };
    const nextId = (prefix) => `${prefix}_${++id_counter.n}`;

    // Project type
    items.push({
      id: nextId('overview'),
      label: 'Project Type',
      value: category,
      source: 'original',
      sourceQuote: null,
      status: 'confirmed',
      priority: null,
    });

    // Project description
    const pt = confirmed.find(f => f.id === 'project_type');
    if (pt) {
      items.push({
        id: nextId('overview'),
        label: 'Project Description',
        value: truncate(rawText, 180),
        source: 'original',
        sourceQuote: pt.quotations && pt.quotations[0] ? pt.quotations[0] : null,
        status: 'confirmed',
        priority: null,
      });
    }

    return items;
  }

  function buildScopeItems(confirmed, clarifiedItems) {
    const items = [];
    const usedLabels = new Set();
    let n = 0;

    for (const f of confirmed) {
      if (FUNCTIONAL_IDS.has(f.id)) continue;
      if (DELIVERABLE_IDS.has(f.id)) continue;
      if (DESIGN_IDS.has(f.id)) continue;
      if (f.id === 'deadline' || f.id === 'budget') continue;

      if (usedLabels.has(f.label)) continue;
      usedLabels.add(f.label);

      items.push({
        id: `scope_${++n}`,
        label: f.label,
        value: f.detail || f.label,
        source: 'original',
        sourceQuote: f.quotations && f.quotations[0] ? f.quotations[0] : null,
        status: 'confirmed',
        priority: null,
      });
    }

    // Clarification additions that belong to scope
    for (const ci of clarifiedItems) {
      const entry = ci.entry;
      const lbl = entry.label || '';
      if (usedLabels.has(lbl)) continue;
      // Only scope-like items (not explicitly functional/deliverable/design)
      const lowerLbl = lbl.toLowerCase();
      const isFuncLabel = [...FUNCTIONAL_IDS].some(id => lowerLbl.includes(id.replace('_', ' ')));
      if (isFuncLabel) continue;

      usedLabels.add(lbl);
      items.push({
        id: `scope_clar_${++n}`,
        label: lbl,
        value: entry.value,
        source: 'clarification',
        sourceQuote: null,
        status: 'confirmed',
        priority: null,
      });
    }

    return items;
  }

  function buildFunctionalItems(confirmed, clarifiedItems, domain) {
    const items = [];
    const usedLabels = new Set();
    let n = 0;

    for (const f of confirmed) {
      if (!FUNCTIONAL_IDS.has(f.id)) continue;
      if (usedLabels.has(f.label)) continue;
      usedLabels.add(f.label);

      items.push({
        id: `func_${++n}`,
        label: f.label,
        value: f.detail || 'Included',
        source: 'original',
        sourceQuote: f.quotations && f.quotations[0] ? f.quotations[0] : null,
        status: 'confirmed',
        priority: null,
      });
    }

    // Clarification items that are functional
    for (const ci of clarifiedItems) {
      const entry = ci.entry;
      const lbl = entry.label || '';
      if (usedLabels.has(lbl)) continue;
      const lowerLbl = lbl.toLowerCase();
      const isFuncLabel = lowerLbl.includes('content') || lowerLbl.includes('feature') ||
        [...FUNCTIONAL_IDS].some(id => lowerLbl.includes(id.replace(/_/g, ' ')));
      if (!isFuncLabel) continue;

      usedLabels.add(lbl);
      items.push({
        id: `func_clar_${++n}`,
        label: lbl,
        value: entry.value,
        source: 'clarification',
        sourceQuote: null,
        status: 'confirmed',
        priority: null,
      });
    }

    return items;
  }

  function buildDesignItems(confirmed, clarifiedItems) {
    const items = [];
    const usedLabels = new Set();
    let n = 0;

    for (const f of confirmed) {
      if (!DESIGN_IDS.has(f.id)) continue;
      if (usedLabels.has(f.label)) continue;
      usedLabels.add(f.label);

      items.push({
        id: `design_${++n}`,
        label: f.label,
        value: f.detail || f.text || f.label,
        source: 'original',
        sourceQuote: f.quotations && f.quotations[0] ? f.quotations[0] : null,
        status: 'confirmed',
        priority: null,
      });
    }

    // Clarification items: colour, platform, design
    for (const ci of clarifiedItems) {
      const entry = ci.entry;
      const lbl = (entry.label || '').toLowerCase();
      if (usedLabels.has(entry.label)) continue;
      if (lbl.includes('colour') || lbl.includes('color') || lbl.includes('platform') ||
          lbl.includes('design') || lbl.includes('responsive')) {
        usedLabels.add(entry.label);
        items.push({
          id: `design_clar_${++n}`,
          label: entry.label,
          value: entry.value,
          source: 'clarification',
          sourceQuote: null,
          status: 'confirmed',
          priority: null,
        });
      }
    }

    return items;
  }

  function buildDeliverableItems(confirmed, clarifiedItems) {
    const items = [];
    const usedLabels = new Set();
    let n = 0;

    for (const f of confirmed) {
      if (!DELIVERABLE_IDS.has(f.id)) continue;
      if (usedLabels.has(f.label)) continue;
      usedLabels.add(f.label);

      items.push({
        id: `deliv_${++n}`,
        label: f.label,
        value: f.detail || 'Required',
        source: 'original',
        sourceQuote: f.quotations && f.quotations[0] ? f.quotations[0] : null,
        status: 'confirmed',
        priority: null,
      });
    }

    // Clarification deliverables
    for (const ci of clarifiedItems) {
      const entry = ci.entry;
      const lbl = (entry.label || '').toLowerCase();
      if (usedLabels.has(entry.label)) continue;
      if (lbl.includes('slide') || lbl.includes('word count') || lbl.includes('duration') ||
          lbl.includes('format') || lbl.includes('concept') || lbl.includes('revision')) {
        usedLabels.add(entry.label);
        items.push({
          id: `deliv_clar_${++n}`,
          label: entry.label,
          value: entry.value,
          source: 'clarification',
          sourceQuote: null,
          status: 'confirmed',
          priority: null,
        });
      }
    }

    return items;
  }

  function buildTimelineItems(confirmed, clarifiedItems, context) {
    // Check clarified deadline first
    const clarDeadline = clarifiedItems.find(ci =>
      ['deadline', 'timeline'].includes(ci.question.sourceFinding && ci.question.sourceFinding.id)
    );
    if (clarDeadline) {
      return [{
        id: 'timeline_1',
        label: 'Project Deadline',
        value: clarDeadline.entry.value,
        source: 'clarification',
        sourceQuote: null,
        status: 'confirmed',
        priority: 'high',
      }];
    }

    // Check confirmed deadline
    const deadlineFinding = confirmed.find(f => f.id === 'deadline');
    if (deadlineFinding) {
      return [{
        id: 'timeline_1',
        label: 'Project Deadline',
        value: deadlineFinding.detail || deadlineFinding.text,
        source: 'original',
        sourceQuote: deadlineFinding.quotations && deadlineFinding.quotations[0] ? deadlineFinding.quotations[0] : null,
        status: 'confirmed',
        priority: null,
      }];
    }

    // Vague timeline
    if (context && context.hasTimeline && context.timelineVague) {
      const vagueText = (context.timelineSegments || []).map(s => s.text).join('; ');
      return [{
        id: 'timeline_1',
        label: 'Project Deadline',
        value: `Vague — "${vagueText}" — To be confirmed`,
        source: 'original',
        sourceQuote: vagueText || null,
        status: 'unclear',
        priority: 'high',
      }];
    }

    // Not specified
    return [{
      id: 'timeline_1',
      label: 'Project Deadline',
      value: 'To be confirmed',
      source: 'generated',
      sourceQuote: null,
      status: 'missing',
      priority: 'high',
    }];
  }

  function buildBudgetItems(confirmed, clarifiedItems, context) {
    // Check clarified budget
    const clarBudget = clarifiedItems.find(ci =>
      ci.question.sourceFinding && ci.question.sourceFinding.id === 'budget'
    );
    if (clarBudget) {
      return [{
        id: 'budget_1',
        label: 'Project Budget',
        value: clarBudget.entry.value,
        source: 'clarification',
        sourceQuote: null,
        status: 'confirmed',
        priority: null,
      }];
    }

    // Confirmed budget
    const budgetFinding = confirmed.find(f => f.id === 'budget');
    if (budgetFinding) {
      return [{
        id: 'budget_1',
        label: 'Project Budget',
        value: budgetFinding.detail || budgetFinding.text,
        source: 'original',
        sourceQuote: budgetFinding.quotations && budgetFinding.quotations[0] ? budgetFinding.quotations[0] : null,
        status: 'confirmed',
        priority: null,
      }];
    }

    // Not specified
    return [{
      id: 'budget_1',
      label: 'Project Budget',
      value: 'Not specified — To be confirmed',
      source: 'generated',
      sourceQuote: null,
      status: 'missing',
      priority: 'high',
    }];
  }

  function buildResponsibilityItems(confirmed, clarifiedItems) {
    const items = [];
    let n = 0;

    // Source footage
    const footage = confirmed.find(f => f.id === 'source_footage');
    if (footage) {
      items.push({
        id: `resp_${++n}`,
        label: 'Source Footage',
        value: 'Provided by client',
        source: 'original',
        sourceQuote: footage.quotations && footage.quotations[0] ? footage.quotations[0] : null,
        status: 'confirmed',
        priority: null,
      });
    }

    // Content writing confirmed
    const contentWriting = confirmed.find(f => f.id === 'content_writing');
    if (contentWriting) {
      items.push({
        id: `resp_${++n}`,
        label: 'Content Writing',
        value: 'Included in project scope',
        source: 'original',
        sourceQuote: contentWriting.quotations && contentWriting.quotations[0] ? contentWriting.quotations[0] : null,
        status: 'confirmed',
        priority: null,
      });
    }

    // Clarified responsibilities
    for (const ci of clarifiedItems) {
      const lbl = (ci.entry.label || '').toLowerCase();
      if (lbl.includes('content') || lbl.includes('footage') || lbl.includes('provide') ||
          lbl.includes('supply') || lbl.includes('responsible') || lbl.includes('platform')) {
        items.push({
          id: `resp_clar_${++n}`,
          label: ci.entry.label,
          value: ci.entry.value,
          source: 'clarification',
          sourceQuote: null,
          status: 'confirmed',
          priority: null,
        });
      }
    }

    return items;
  }

  function buildExclusionItems(excluded, clarifiedExclusions) {
    const items = [];
    let n = 0;

    for (const e of excluded) {
      items.push({
        id: `excl_${++n}`,
        label: e.label,
        value: e.quotations && e.quotations[0] ? `"${e.quotations[0]}"` : 'Explicitly excluded',
        source: 'original',
        sourceQuote: e.quotations && e.quotations[0] ? e.quotations[0] : null,
        status: 'excluded',
        priority: null,
      });
    }

    for (const e of clarifiedExclusions) {
      items.push({
        id: `excl_clar_${++n}`,
        label: e.label || 'Excluded item',
        value: e.value || 'Explicitly excluded by freelancer',
        source: 'clarification',
        sourceQuote: null,
        status: 'excluded',
        priority: null,
      });
    }

    return items;
  }

  function buildPendingItems(unclear, missing, pendingQuestions, allQuestions) {
    const items = [];
    let n = 0;
    const usedIds = new Set();

    // Unclear findings not resolved by a clear answer
    const resolvedIds = new Set(
      allQuestions
        .filter(q => q.processedAnswer && q.processedAnswer.status === 'clear')
        .map(q => q.sourceFinding && q.sourceFinding.id)
        .filter(Boolean)
    );

    for (const f of unclear) {
      if (resolvedIds.has(f.id)) continue;
      if (usedIds.has(f.id)) continue;
      usedIds.add(f.id);

      items.push({
        id: `pending_unc_${++n}`,
        label: f.label,
        value: f.explanation || 'Requires clarification before work begins.',
        source: 'original',
        sourceQuote: f.quotations && f.quotations[0] ? f.quotations[0] : null,
        status: 'unclear',
        priority: 'medium',
      });
    }

    // Missing findings not resolved
    for (const f of missing) {
      if (resolvedIds.has(f.id)) continue;
      if (usedIds.has(f.id)) continue;
      usedIds.add(f.id);

      items.push({
        id: `pending_miss_${++n}`,
        label: f.label,
        value: f.reason || 'Not specified in the original request.',
        source: 'generated',
        sourceQuote: null,
        status: 'missing',
        priority: 'medium',
      });
    }

    // Pending questions (skipped/incomplete/ambiguous) — dedup by sourceFinding.id
    for (const q of pendingQuestions) {
      const fid = q.sourceFinding && q.sourceFinding.id ? q.sourceFinding.id : q.id;
      if (usedIds.has(fid)) continue;
      usedIds.add(fid);

      const status = q.processedAnswer ? q.processedAnswer.status : 'skipped';
      const value = (status === 'incomplete' || status === 'ambiguous') && q.processedAnswer && q.processedAnswer.issue
        ? q.processedAnswer.issue
        : 'Not yet answered.';

      items.push({
        id: `pending_q_${++n}`,
        label: q.sourceFinding ? q.sourceFinding.label : 'Clarification required',
        value,
        source: 'generated',
        sourceQuote: null,
        status: status === 'skipped' ? 'missing' : 'unclear',
        priority: q.priority || 'medium',
      });
    }

    return items;
  }

  function buildNoteItems(contradictions, isVagueInput, unclear) {
    const items = [];
    let n = 0;

    // Contradiction answers from Stage 2
    for (const q of contradictions) {
      items.push({
        id: `note_contra_${++n}`,
        label: 'Unresolved Contradiction',
        value: q.processedAnswer && q.processedAnswer.issue
          ? q.processedAnswer.issue
          : 'A contradiction was detected in the answers and must be resolved.',
        source: 'original',
        sourceQuote: null,
        status: 'contradictory',
        priority: 'high',
      });
    }

    // Stage 1 contradictions (type=contradiction in unclear)
    for (const f of unclear) {
      if (f.type === 'contradiction') {
        items.push({
          id: `note_s1contra_${++n}`,
          label: f.label || 'Conflicting Requirement',
          value: f.explanation || 'Contradictory requirements were detected in the original request.',
          source: 'original',
          sourceQuote: f.quotations && f.quotations[0] ? f.quotations[0] : null,
          status: 'contradictory',
          priority: 'high',
        });
      }
    }

    // Vague input note
    if (isVagueInput) {
      items.push({
        id: `note_vague_${++n}`,
        label: 'Insufficient Project Definition',
        value: 'The original request lacked sufficient detail for a complete analysis. Results are based only on what was explicitly stated. Request a more detailed brief from the client before proceeding.',
        source: 'generated',
        sourceQuote: null,
        status: 'unclear',
        priority: 'high',
      });
    }

    return items;
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  function truncate(text, maxLen) {
    if (!text) return '';
    text = text.trim();
    if (text.length <= maxLen) return text;
    return text.substring(0, maxLen - 3) + '...';
  }

  function createEmptyBrief() {
    return {
      title: 'Untitled Project',
      category: 'General Project',
      summary: 'No analysis data available. Run Stage 1 analysis first.',
      readiness: 'incomplete',
      readinessReasons: ['No analysis data available.'],
      sections: [],
    };
  }

  return { generate };

})();
