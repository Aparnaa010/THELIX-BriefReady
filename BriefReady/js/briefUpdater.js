/**
 * briefUpdater.js
 * Merges clarification answers into the draft brief.
 *
 * Rules:
 * - Retains all original confirmed requirements.
 * - Incorporates clear answers as new confirmed items.
 * - Never silently overwrites an existing confirmed requirement.
 * - Marks contradictions explicitly until resolved.
 * - Keeps unresolved items as "To be confirmed".
 * - Preserves explicit exclusions from both Stage 1 and clarification.
 * - Clearly marks clarification-sourced additions.
 */

const BriefUpdater = (() => {

  /**
   * Generate an updated brief from the original analysis and processed questions.
   *
   * @param {object} analysisResult — Stage 1 AnalysisResult
   * @param {Array}  questions      — Stage 2 questions with status/processedAnswer
   * @returns {string}              — updated brief text
   */
  function generateUpdated(analysisResult, questions) {
    const { domain, context, findings } = analysisResult;
    const { confirmed, unclear, excluded, missing } = findings;

    const now = new Date();
    const dateStr = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const projectType = domain.primary ? domain.primary.label : 'Unspecified Project';

    // Separate answered questions by outcome
    const clearedAnswers    = questions.filter(q => q.processedAnswer && q.processedAnswer.status === 'clear');
    const excludedAnswers   = questions.filter(q => q.processedAnswer && q.processedAnswer.status === 'excluded');
    const contradictions    = questions.filter(q => q.processedAnswer && q.processedAnswer.status === 'contradictory');
    const incompleteAnswers = questions.filter(q => q.processedAnswer && ['incomplete', 'ambiguous'].includes(q.processedAnswer.status));
    const skippedQuestions  = questions.filter(q => !q.processedAnswer || q.processedAnswer.status === 'skipped');

    // Build merged confirmed scope (original + clarification)
    const clarificationAdds = clearedAnswers
      .filter(q => q.processedAnswer.briefEntry && q.processedAnswer.briefEntry.classification === 'confirmed')
      .map(q => q.processedAnswer.briefEntry);

    const clarificationExclusions = excludedAnswers
      .filter(q => q.processedAnswer.briefEntry)
      .map(q => q.processedAnswer.briefEntry);

    // Compute progress stats
    const totalQ       = questions.length;
    const answeredQ    = questions.filter(q => q.processedAnswer && q.processedAnswer.status !== 'skipped').length;
    const resolvedQ    = clearedAnswers.length + excludedAnswers.length;
    const unresolvedQ  = totalQ - resolvedQ;

    const lines = [];

    // ── Header ─────────────────────────────────────────────────────────────
    lines.push(`PROJECT BRIEF`);
    lines.push(`Date: ${dateStr}`);
    lines.push(`Status: Revised Draft — Stage 2 Clarification Applied`);
    lines.push('');
    lines.push(`Clarification Progress: ${resolvedQ} of ${totalQ} questions resolved`);
    lines.push('');
    lines.push('─'.repeat(60));
    lines.push('');

    // ── 1. Project Overview ────────────────────────────────────────────────
    lines.push('1. PROJECT OVERVIEW');
    lines.push('');
    lines.push(`Project Type: ${projectType}`);
    lines.push(`Client Request Summary: ${truncate(analysisResult.rawText, 200)}`);
    lines.push('');

    // ── 2. Project Objectives ──────────────────────────────────────────────
    lines.push('2. PROJECT OBJECTIVES');
    lines.push('');
    const industryFinding  = confirmed.find(f => f.id === 'industry_website');
    const portfolioFinding = confirmed.find(f => f.id === 'portfolio_website');
    const businessFinding  = confirmed.find(f => f.id === 'business_website');
    const foodFinding      = confirmed.find(f => f.id === 'food_delivery');

    if (industryFinding) {
      lines.push(`- Develop a ${industryFinding.detail || projectType} for the client's business.`);
    } else if (portfolioFinding) {
      lines.push(`- Build a professional portfolio website to showcase the client's work.`);
    } else if (businessFinding) {
      lines.push(`- Develop a professional business website for the client.`);
    } else if (foodFinding) {
      lines.push(`- Develop a food delivery mobile application.`);
    } else {
      lines.push(`- Deliver a ${projectType} that meets the client's stated requirements.`);
    }
    lines.push(`- Deliver all confirmed features within the agreed scope.`);
    if (unresolvedQ > 0) {
      lines.push(`- Resolve ${unresolvedQ} outstanding clarification item(s) before work commences.`);
    }
    lines.push('');

    // ── 3. Project Type ────────────────────────────────────────────────────
    lines.push('3. PROJECT TYPE');
    lines.push('');
    lines.push(`Primary: ${projectType}`);
    if (domain.secondary) lines.push(`Secondary: ${domain.secondary.label}`);
    lines.push('');

    // ── 4. Confirmed Scope ─────────────────────────────────────────────────
    const originalConfirmed = confirmed.filter(f => f.id !== 'project_type');

    if (originalConfirmed.length > 0 || clarificationAdds.length > 0) {
      lines.push('4. CONFIRMED SCOPE');
      lines.push('');

      if (originalConfirmed.length > 0) {
        lines.push('  From original request:');
        for (const item of originalConfirmed) {
          const detail = item.detail ? ` — ${item.detail}` : '';
          lines.push(`  - ${item.label}${detail}`);
        }
      }

      if (clarificationAdds.length > 0) {
        lines.push('');
        lines.push('  Confirmed through clarification:');
        for (const entry of clarificationAdds) {
          lines.push(`  - ${entry.label}: ${entry.value}  [Clarified]`);
        }
      }

      lines.push('');
    }

    // ── 5. Requested Features ─────────────────────────────────────────────
    const featureIds = [
      'contact_form','gallery','online_booking','payment','user_registration',
      'restaurant_listings','shopping_cart','subtitles','background_music',
      'source_footage','seo','cms','responsive_design','analytics',
      'social_media_integration','newsletter','push_notifications',
      'multilingual','ecommerce_store','maintenance','training'
    ];
    const featureItems = confirmed.filter(f => featureIds.includes(f.id));
    const clarificationFeatures = clarificationAdds.filter(e =>
      !originalConfirmed.some(f => f.label === e.label)
    );

    if (featureItems.length > 0 || clarificationFeatures.length > 0) {
      lines.push('5. REQUESTED FEATURES');
      lines.push('');
      for (const item of featureItems) lines.push(`  - ${item.label}`);
      for (const entry of clarificationFeatures) {
        if (!featureItems.some(f => f.label === entry.label)) {
          lines.push(`  - ${entry.label}: ${entry.value}  [Clarified]`);
        }
      }
      lines.push('');
    }

    // ── 6. Deliverables ────────────────────────────────────────────────────
    const deliverableIds = ['file_formats','design_concepts','video_count','slide_deck','brand_guide','logo_design'];
    const deliverables = confirmed.filter(f => deliverableIds.includes(f.id));
    if (deliverables.length > 0) {
      lines.push('6. DELIVERABLES');
      lines.push('');
      for (const item of deliverables) {
        const detail = item.detail ? ` (${item.detail})` : '';
        lines.push(`  - ${item.label}${detail}`);
      }
      lines.push('');
    }

    // ── 7. Timeline ────────────────────────────────────────────────────────
    lines.push('7. TIMELINE');
    lines.push('');
    const deadlineFinding  = confirmed.find(f => f.id === 'deadline');
    const clarifiedDeadline = clearedAnswers.find(q => ['deadline','timeline'].includes(q.sourceFinding?.id));

    if (clarifiedDeadline) {
      lines.push(`  Deadline: ${clarifiedDeadline.processedAnswer.value}  [Clarified]`);
    } else if (deadlineFinding) {
      lines.push(`  Deadline: ${deadlineFinding.detail || deadlineFinding.text}`);
    } else if (context.hasTimeline && context.timelineVague) {
      const vagueText = context.timelineSegments.map(s => s.text).join('; ');
      lines.push(`  Deadline: Mentioned but vague — "${vagueText}" — To be confirmed.`);
    } else {
      const timelineQ = skippedQuestions.find(q => ['deadline','timeline'].includes(q.sourceFinding?.id));
      if (timelineQ) {
        lines.push(`  Deadline: To be confirmed.  ← Awaiting clarification`);
      } else {
        lines.push(`  Deadline: To be confirmed.`);
      }
    }
    lines.push('');

    // ── 8. Budget ──────────────────────────────────────────────────────────
    lines.push('8. BUDGET');
    lines.push('');
    const budgetFinding = confirmed.find(f => f.id === 'budget');
    const clarifiedBudget = clearedAnswers.find(q => q.sourceFinding?.id === 'budget');

    if (clarifiedBudget) {
      lines.push(`  Budget: ${clarifiedBudget.processedAnswer.value}  [Clarified]`);
    } else if (budgetFinding) {
      lines.push(`  Budget: ${budgetFinding.detail || budgetFinding.text}`);
    } else {
      lines.push(`  Budget: Not specified — To be confirmed.`);
    }
    lines.push('');

    // ── 9. Responsibilities ────────────────────────────────────────────────
    const footageFinding  = confirmed.find(f => f.id === 'source_footage');
    const contentFinding  = confirmed.find(f => f.id === 'content_writing');
    const clarifiedContent = clearedAnswers.find(q => q.sourceFinding?.id === 'content_responsibility');
    const clarifiedPlatform = clearedAnswers.find(q => q.sourceFinding?.id === 'platform');

    const hasResponsibilities = footageFinding || contentFinding || clarifiedContent || clarifiedPlatform;
    if (hasResponsibilities) {
      lines.push('9. RESPONSIBILITIES');
      lines.push('');
      if (footageFinding)   lines.push(`  - Source footage: Provided by client`);
      if (contentFinding)   lines.push(`  - Content writing: Included in scope`);
      if (clarifiedContent) lines.push(`  - Content: ${clarifiedContent.processedAnswer.value}  [Clarified]`);
      if (clarifiedPlatform) lines.push(`  - Target Platform: ${clarifiedPlatform.processedAnswer.value}  [Clarified]`);
      lines.push('');
    }

    // ── 10. Technical Requirements ─────────────────────────────────────────
    const techIds = ['responsive_design','cms','seo','analytics'];
    const techItems = confirmed.filter(f => techIds.includes(f.id));
    const clarifiedTech = clearedAnswers.filter(q =>
      ['platform','tech_stack','responsive','backend'].includes(q.sourceFinding?.id)
    );
    if (techItems.length > 0 || clarifiedTech.length > 0 || context.hasPlatform) {
      lines.push('10. TECHNICAL REQUIREMENTS');
      lines.push('');
      for (const item of techItems) lines.push(`  - ${item.label}`);
      if (context.hasPlatform && !clarifiedPlatform) {
        const platformText = context.platformSegments.map(s => s.text).join('; ');
        lines.push(`  - Platform: ${platformText}`);
      }
      for (const q of clarifiedTech) {
        if (!clarifiedPlatform || q.sourceFinding?.id !== 'platform') {
          lines.push(`  - ${q.sourceFinding?.label || 'Technical requirement'}: ${q.processedAnswer.value}  [Clarified]`);
        }
      }
      lines.push('');
    }

    // ── 11. Explicit Exclusions ────────────────────────────────────────────
    const allExclusions = [
      ...excluded.map(e => ({ label: e.label, source: 'original', quote: e.quotations?.[0] || e.text })),
      ...clarificationExclusions.map(e => ({ label: e.label, source: 'clarification', quote: e.value }))
    ];
    if (allExclusions.length > 0) {
      lines.push('11. EXPLICIT EXCLUSIONS');
      lines.push('');
      lines.push('  The following are explicitly excluded from this project:');
      lines.push('');
      for (const ex of allExclusions) {
        const tag = ex.source === 'clarification' ? '  [Clarified]' : '';
        lines.push(`  - ${ex.label}: "${ex.quote}"${tag}`);
      }
      lines.push('');
    }

    // ── 12. Contradictions (unresolved) ───────────────────────────────────
    if (contradictions.length > 0) {
      lines.push('12. UNRESOLVED CONTRADICTIONS — Must Be Confirmed');
      lines.push('');
      for (const q of contradictions) {
        lines.push(`  ⚡ ${q.sourceFinding?.label || 'Requirement'}`);
        lines.push(`     Issue: ${q.processedAnswer.issue}`);
        lines.push(`     Follow-up: ${q.processedAnswer.followUpText}`);
        lines.push('');
      }
    }

    // ── 13. Unclear Requirements (residual) ───────────────────────────────
    const answeredIds = new Set(questions.map(q => q.sourceFinding?.id).filter(Boolean));
    const residualUnclear = unclear.filter(f =>
      !answeredIds.has(f.id) || questions.find(q => q.sourceFinding?.id === f.id && q.processedAnswer?.status === 'unclear')
    );
    if (residualUnclear.length > 0) {
      lines.push('13. UNCLEAR REQUIREMENTS — Requires Clarification');
      lines.push('');
      for (const item of residualUnclear) {
        lines.push(`  - ${item.label}`);
        if (item.explanation) lines.push(`    Note: ${item.explanation}`);
        lines.push('');
      }
    }

    // ── 14. Incomplete / Ambiguous Answers ────────────────────────────────
    if (incompleteAnswers.length > 0) {
      lines.push('14. INCOMPLETE ANSWERS — Needs Further Clarification');
      lines.push('');
      for (const q of incompleteAnswers) {
        lines.push(`  - ${q.sourceFinding?.label || q.text}`);
        lines.push(`    Answer given: "${q.answer}"`);
        lines.push(`    Issue: ${q.processedAnswer.issue}`);
        if (q.processedAnswer.followUpText) {
          lines.push(`    Follow-up needed: ${q.processedAnswer.followUpText}`);
        }
        lines.push('');
      }
    }

    // ── 15. Missing Information (unanswered questions) ────────────────────
    const unansweredMissing = missing.filter(f => {
      const q = questions.find(q2 => q2.sourceFinding?.id === f.id);
      return !q || !q.processedAnswer || q.processedAnswer.status === 'skipped';
    });
    if (unansweredMissing.length > 0) {
      lines.push('15. MISSING INFORMATION — To Be Confirmed');
      lines.push('');
      for (const item of unansweredMissing) {
        lines.push(`  - ${item.label}`);
        lines.push(`    Reason: ${item.reason}`);
        lines.push('');
      }
    }

    // ── Footer ─────────────────────────────────────────────────────────────
    lines.push('─'.repeat(60));
    lines.push('');
    lines.push('NOTES');
    lines.push('');
    lines.push('This brief was updated after Stage 2 clarification.');
    lines.push('Items marked [Clarified] were added from clarification answers.');
    lines.push('All remaining unclear items must be resolved before final scope agreement.');
    lines.push('');
    lines.push(`Updated by BriefReady — ${dateStr}`);

    return lines.join('\n');
  }

  function truncate(text, maxLen) {
    if (!text) return '';
    text = text.trim();
    if (text.length <= maxLen) return text;
    return text.substring(0, maxLen - 3) + '...';
  }

  return { generateUpdated };

})();
