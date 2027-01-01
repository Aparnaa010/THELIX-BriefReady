/**
 * briefGenerator.js
 * Generates an editable initial project brief from analysis results.
 * Never invents requirements. Marks unknowns as "To be confirmed".
 */

const BriefGenerator = (() => {

  function generate({ rawText, domain, context, confirmed, unclear, excluded, missing }) {
    const lines = [];
    const now = new Date();
    const dateStr = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

    const projectType = domain.primary ? domain.primary.label : 'Unspecified Project';

    // ── Header ─────────────────────────────────────────────────────────────
    lines.push(`PROJECT BRIEF`);
    lines.push(`Date: ${dateStr}`);
    lines.push(`Status: Initial Draft — Pending Client Confirmation`);
    lines.push('');
    lines.push('─'.repeat(60));
    lines.push('');

    // ── 1. Project Overview ────────────────────────────────────────────────
    lines.push('1. PROJECT OVERVIEW');
    lines.push('');

    const projectTypeFinding = confirmed.find(f => f.id === 'project_type');
    if (projectTypeFinding) {
      lines.push(`Project Type: ${projectType}`);
      lines.push(`Client Request Summary: ${truncate(rawText, 200)}`);
    } else {
      lines.push(`Project Type: ${projectType}`);
      lines.push(`Client Request Summary: ${truncate(rawText, 200)}`);
    }
    lines.push('');

    // ── 2. Project Objectives ──────────────────────────────────────────────
    lines.push('2. PROJECT OBJECTIVES');
    lines.push('');

    const industryFinding = confirmed.find(f => f.id === 'industry_website');
    const portfolioFinding = confirmed.find(f => f.id === 'portfolio_website');
    const businessFinding = confirmed.find(f => f.id === 'business_website');
    const foodFinding = confirmed.find(f => f.id === 'food_delivery');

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
    if (unclear.length > 0) {
      lines.push(`- Resolve ${unclear.length} unclear requirement(s) before work commences.`);
    }
    lines.push('');

    // ── 3. Project Type ────────────────────────────────────────────────────
    lines.push('3. PROJECT TYPE');
    lines.push('');
    lines.push(`Primary: ${projectType}`);
    if (domain.secondary) {
      lines.push(`Secondary: ${domain.secondary.label}`);
    }
    lines.push('');

    // ── 4. Confirmed Scope ─────────────────────────────────────────────────
    if (confirmed.length > 0) {
      lines.push('4. CONFIRMED SCOPE');
      lines.push('');
      for (const item of confirmed) {
        if (item.id === 'project_type') continue; // already covered above
        const detail = item.detail ? ` — ${item.detail}` : '';
        lines.push(`- ${item.label}${detail}`);
      }
      lines.push('');
    }

    // ── 5. Requested Features ─────────────────────────────────────────────
    const featureIds = [
      'contact_form', 'gallery', 'online_booking', 'payment', 'user_registration',
      'restaurant_listings', 'shopping_cart', 'subtitles', 'background_music',
      'source_footage', 'seo', 'cms', 'responsive_design', 'analytics',
      'social_media_integration', 'newsletter', 'push_notifications',
      'multilingual', 'ecommerce_store', 'maintenance', 'training'
    ];
    const featureItems = confirmed.filter(f => featureIds.includes(f.id));

    if (featureItems.length > 0) {
      lines.push('5. REQUESTED FEATURES');
      lines.push('');
      for (const item of featureItems) {
        lines.push(`- ${item.label}`);
      }
      lines.push('');
    }

    // ── 6. Deliverables ────────────────────────────────────────────────────
    const deliverableIds = [
      'file_formats', 'design_concepts', 'video_count', 'slide_deck',
      'brand_guide', 'logo_design'
    ];
    const deliverables = confirmed.filter(f => deliverableIds.includes(f.id));

    if (deliverables.length > 0) {
      lines.push('6. DELIVERABLES');
      lines.push('');
      for (const item of deliverables) {
        const detail = item.detail ? ` (${item.detail})` : '';
        lines.push(`- ${item.label}${detail}`);
      }
      lines.push('');
    }

    // ── 7. Timeline ────────────────────────────────────────────────────────
    lines.push('7. TIMELINE');
    lines.push('');
    const deadlineFinding = confirmed.find(f => f.id === 'deadline');
    const unclearDeadline = unclear.find(f => f.id === 'deadline' ||
      /deadline|timeline|schedule/i.test(f.label));

    if (deadlineFinding) {
      lines.push(`Deadline: ${deadlineFinding.detail || deadlineFinding.text}`);
    } else if (unclearDeadline) {
      lines.push(`Deadline: Vague — "${unclearDeadline.text}" — To be confirmed.`);
    } else if (context.hasTimeline && context.timelineVague) {
      const vagueText = context.timelineSegments.map(s => s.text).join('; ');
      lines.push(`Deadline: Mentioned but vague — "${vagueText}" — To be confirmed.`);
    } else {
      lines.push(`Deadline: To be confirmed.`);
    }
    lines.push('');

    // ── 8. Budget ──────────────────────────────────────────────────────────
    lines.push('8. BUDGET');
    lines.push('');
    const budgetFinding = confirmed.find(f => f.id === 'budget');
    if (budgetFinding) {
      lines.push(`Budget: ${budgetFinding.detail || budgetFinding.text}`);
    } else if (context.hasBudget) {
      lines.push(`Budget: Mentioned — To be confirmed.`);
    } else {
      lines.push(`Budget: Not specified — To be confirmed.`);
    }
    lines.push('');

    // ── 9. Responsibilities ────────────────────────────────────────────────
    const footageFinding = confirmed.find(f => f.id === 'source_footage');
    const contentFinding = confirmed.find(f => f.id === 'content_writing');
    if (footageFinding || contentFinding) {
      lines.push('9. RESPONSIBILITIES');
      lines.push('');
      if (footageFinding) {
        lines.push(`- Source footage: Provided by client`);
      }
      if (contentFinding) {
        lines.push(`- Content writing: Included in scope`);
      }
      lines.push('');
    }

    // ── 10. Technical Requirements ─────────────────────────────────────────
    const techIds = ['responsive_design', 'cms', 'seo', 'analytics', 'platform'];
    const techItems = confirmed.filter(f => techIds.includes(f.id));

    if (techItems.length > 0 || context.hasPlatform) {
      lines.push('10. TECHNICAL REQUIREMENTS');
      lines.push('');
      for (const item of techItems) {
        lines.push(`- ${item.label}`);
      }
      if (context.hasPlatform && !techItems.find(f => f.id === 'platform')) {
        const platformText = context.platformSegments.map(s => s.text).join('; ');
        lines.push(`- Platform: ${platformText}`);
      }
      lines.push('');
    }

    // ── 11. Explicit Exclusions ────────────────────────────────────────────
    if (excluded.length > 0) {
      lines.push('11. EXPLICIT EXCLUSIONS');
      lines.push('');
      lines.push('The following are explicitly excluded from this project:');
      lines.push('');
      for (const item of excluded) {
        lines.push(`- ${item.label}: "${item.quotations[0] || item.text}"`);
      }
      lines.push('');
    }

    // ── 12. Unclear Requirements ───────────────────────────────────────────
    if (unclear.length > 0) {
      lines.push('12. UNCLEAR REQUIREMENTS — Requires Clarification');
      lines.push('');
      for (const item of unclear) {
        lines.push(`- ${item.label}`);
        if (item.explanation) {
          lines.push(`  Note: ${item.explanation}`);
        }
        lines.push('');
      }
    }

    // ── 13. Missing Information ────────────────────────────────────────────
    if (missing.length > 0) {
      lines.push('13. MISSING INFORMATION — Must Be Confirmed');
      lines.push('');
      for (const item of missing) {
        lines.push(`- ${item.label}`);
        lines.push(`  Reason: ${item.reason}`);
        lines.push('');
      }
    }

    // ── Footer ─────────────────────────────────────────────────────────────
    lines.push('─'.repeat(60));
    lines.push('');
    lines.push('NOTES');
    lines.push('');
    lines.push('This is an automatically generated initial draft brief.');
    lines.push('It is based on the client\'s original message only.');
    lines.push('All unclear items and missing information must be resolved');
    lines.push('before final scope agreement and work commencement.');
    lines.push('');
    lines.push(`Generated by BriefReady — ${dateStr}`);

    return lines.join('\n');
  }

  function truncate(text, maxLen) {
    if (!text) return '';
    text = text.trim();
    if (text.length <= maxLen) return text;
    return text.substring(0, maxLen - 3) + '...';
  }

  return { generate };

})();
