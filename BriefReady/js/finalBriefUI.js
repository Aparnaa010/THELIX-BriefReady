/**
 * finalBriefUI.js
 * Renders and manages the Stage 3 Final Brief view.
 * Depends on: FinalBriefGenerator, UI (for switchView)
 */

const FinalBriefUI = (() => {

  // ── Module state ─────────────────────────────────────────────────────────
  let state = {
    briefData: null,
    analysisResult: null,
    questions: [],
    plainText: '',
    originalPlainText: '',
    edited: false,
  };

  // ── Public API ────────────────────────────────────────────────────────────

  function init(analysisResult, questions) {
    state.analysisResult = analysisResult || null;
    state.questions      = questions || [];
    state.edited         = false;

    if (!analysisResult || analysisResult.status !== 'success') {
      renderNeedsAnalysis();
      return;
    }

    state.briefData = FinalBriefGenerator.generate(analysisResult, state.questions);
    state.plainText = buildPlainText(state.briefData);
    state.originalPlainText = state.plainText;

    render();
  }

  function refresh() {
    const s2State = (typeof ClarificationUI !== 'undefined') ? ClarificationUI.getState() : null;
    init(state.analysisResult, s2State ? s2State.questions : state.questions);
  }

  // ── Rendering ─────────────────────────────────────────────────────────────

  function render() {
    const view = document.getElementById('view-finalise');
    if (!view) return;

    view.innerHTML = buildViewHTML(state.briefData);
    attachEventListeners();

    // Populate plain-text editor
    const editor = document.getElementById('final-brief-editor');
    if (editor) {
      editor.value = state.plainText;
    }
  }

  function renderNeedsAnalysis() {
    const view = document.getElementById('view-finalise');
    if (!view) return;
    view.innerHTML = `
      <div class="finalbrief-topbar">
        <span class="topbar-title">Final Brief</span>
        <div class="finalbrief-topbar-right">
          <div class="stage-progress-pills">
            <span class="stage-pill stage-pill--done">Stage 1 ✓</span>
            <span class="stage-pill stage-pill--done">Stage 2 ✓</span>
            <span class="stage-pill stage-pill--active">Stage 3</span>
          </div>
        </div>
      </div>
      <div class="clar-empty-state">
        <div class="clar-empty-icon">📄</div>
        <h2 class="clar-empty-title">No analysis to finalise</h2>
        <p class="clar-empty-text">Complete Stage 1 analysis and Stage 2 clarification before generating the final brief.</p>
        <button class="btn btn-primary" onclick="UI.switchView('analysis')">Go to Analysis</button>
      </div>
    `;
  }

  function buildViewHTML(briefData) {
    if (!briefData) return '';
    const readinessLabel   = getReadinessLabel(briefData.readiness);
    const readinessClass   = `readiness-${briefData.readiness}`;

    return `
      <!-- Topbar -->
      <div class="finalbrief-topbar">
        <span class="topbar-title">Final Brief</span>
        <div class="finalbrief-topbar-right">
          <span class="domain-badge-inline">${escHtml(briefData.category)}</span>
          <div class="stage-progress-pills">
            <span class="stage-pill stage-pill--done">Stage 1 ✓</span>
            <span class="stage-pill stage-pill--done">Stage 2 ✓</span>
            <span class="stage-pill stage-pill--active">Stage 3</span>
          </div>
        </div>
      </div>

      <!-- Action bar -->
      <div class="finalbrief-actions" id="finalbrief-actions">
        <div class="finalbrief-actions-left">
          <button class="btn btn-secondary btn-sm" id="btn-back-clarification">← Back to Clarification</button>
          <button class="btn btn-secondary btn-sm" id="btn-regenerate">↻ Regenerate</button>
        </div>
        <div class="finalbrief-actions-right">
          <span class="brief-edited-badge" id="final-edited-badge" style="display:none;">Edited</span>
          <button class="btn-brief btn-brief-reset" id="btn-final-reset">Reset</button>
          <button class="btn btn-secondary btn-sm" id="btn-copy">Copy Brief</button>
          <button class="btn btn-primary btn-sm" id="btn-print">
            <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M5 1a2 2 0 00-2 2v1H2a2 2 0 00-2 2v3a2 2 0 002 2h1v1a2 2 0 002 2h6a2 2 0 002-2v-1h1a2 2 0 002-2V6a2 2 0 00-2-2h-1V3a2 2 0 00-2-2H5zm4 9v3H5v-3h4zm3-3H4V3h8v4zM4 7h1v1H4V7zm2 0h1v1H6V7z"/>
            </svg>
            Print
          </button>
        </div>
      </div>

      <!-- Readiness banner -->
      <div class="readiness-banner ${readinessClass}" role="status">
        <span class="readiness-icon">${getReadinessIcon(briefData.readiness)}</span>
        <div class="readiness-content">
          <strong class="readiness-label">${readinessLabel}</strong>
          <ul class="readiness-reasons">
            ${briefData.readinessReasons.map(r => `<li>${escHtml(r)}</li>`).join('')}
          </ul>
        </div>
      </div>

      <!-- Split layout -->
      <div class="finalbrief-split">

        <!-- LEFT: Document preview -->
        <div class="finalbrief-doc-panel" role="region" aria-label="Brief document preview">
          <div class="finalbrief-doc" id="finalbrief-doc">
            ${buildDocumentHTML(briefData)}
          </div>
        </div>

        <!-- RIGHT: Plain-text editor -->
        <div class="finalbrief-editor-panel" role="region" aria-label="Plain text brief editor">
          <div class="panel-header">
            <span class="panel-title">Plain Text Brief</span>
            <p class="brief-hint" style="margin:0;">Edit freely. Use Copy or Print to export.</p>
          </div>
          <div class="finalbrief-editor-wrapper">
            <textarea
              class="brief-editor finalbrief-textarea"
              id="final-brief-editor"
              spellcheck="true"
              aria-label="Plain text brief editor"
            ></textarea>
          </div>
        </div>

      </div>
    `;
  }

  function buildDocumentHTML(briefData) {
    const now     = new Date();
    const dateStr = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const parts   = [];

    parts.push(`
      <div class="doc-title">${escHtml(briefData.title)}</div>
      <div class="doc-meta">
        <span class="doc-meta-item">${escHtml(briefData.category)}</span>
        <span class="doc-meta-sep">·</span>
        <span class="doc-meta-item">${escHtml(dateStr)}</span>
        <span class="doc-meta-sep">·</span>
        <span class="readiness-badge readiness-badge--${briefData.readiness}">${getReadinessLabel(briefData.readiness)}</span>
      </div>
      <div class="doc-summary">${escHtml(briefData.summary)}</div>
      <hr class="doc-divider" />
    `);

    for (const section of briefData.sections) {
      parts.push(buildSectionHTML(section));
    }

    parts.push(`
      <div class="doc-footer">
        <p>Generated by <strong>THILIX BriefReady</strong> — Understand. Clarify. Create.</p>
        <p>${escHtml(dateStr)}</p>
      </div>
    `);

    return parts.join('');
  }

  function buildSectionHTML(section) {
    if (!section.items || section.items.length === 0) return '';

    const itemsHTML = section.items.map(item => buildItemHTML(item, section.id)).join('');

    return `
      <div class="doc-section" id="doc-section-${escHtml(section.id)}">
        <h2 class="doc-section-title">${escHtml(section.title)}</h2>
        <div class="doc-items">
          ${itemsHTML}
        </div>
      </div>
    `;
  }

  function buildItemHTML(item, sectionId) {
    const sourceBadgeClass = getSourceBadgeClass(item.source);
    const sourceBadgeLabel = getSourceBadgeLabel(item.source);
    const statusClass      = getStatusClass(item.status);

    // Source quote (collapsible)
    const quoteHTML = item.sourceQuote
      ? `<div class="source-quote-block" id="quote-${escHtml(item.id)}">
           <button class="source-quote-toggle" data-quote-target="quote-body-${escHtml(item.id)}" aria-expanded="false">
             <span class="quote-toggle-icon">›</span> Source quote
           </button>
           <blockquote class="source-quote-body" id="quote-body-${escHtml(item.id)}" style="display:none;">
             ${escHtml(item.sourceQuote)}
           </blockquote>
         </div>`
      : '';

    // Contradiction warning
    if (item.status === 'contradictory') {
      return `
        <div class="doc-item contradiction-card" data-status="${item.status}" data-section="${escHtml(sectionId)}">
          <div class="contradiction-header">
            <span class="contradiction-icon">⚡</span>
            <span class="doc-item-label">${escHtml(item.label)}</span>
          </div>
          <p class="doc-item-value">${escHtml(item.value)}</p>
          ${item.priority ? `<span class="priority-badge badge-${escHtml(item.priority)}">${capitalise(item.priority)} priority</span>` : ''}
        </div>
      `;
    }

    // Pending item
    if (sectionId === 'pending' || item.status === 'missing' || item.status === 'unclear') {
      const priorityBadge = item.priority
        ? `<span class="priority-badge badge-${escHtml(item.priority)}">${capitalise(item.priority)}</span>`
        : '';
      return `
        <div class="doc-item pending-item" data-status="${item.status}" data-section="${escHtml(sectionId)}">
          <div class="doc-item-label-row">
            <span class="doc-item-label">${escHtml(item.label)}</span>
            <span class="source-badge ${sourceBadgeClass}">${escHtml(sourceBadgeLabel)}</span>
            ${priorityBadge}
          </div>
          <p class="doc-item-value">${escHtml(item.value)}</p>
          ${quoteHTML}
        </div>
      `;
    }

    // Exclusion item
    if (item.status === 'excluded') {
      return `
        <div class="doc-item excluded-item" data-status="${item.status}" data-section="${escHtml(sectionId)}">
          <div class="doc-item-label-row">
            <span class="doc-item-label">${escHtml(item.label)}</span>
            <span class="source-badge ${sourceBadgeClass}">${escHtml(sourceBadgeLabel)}</span>
            <span class="excl-badge">Excluded</span>
          </div>
          <p class="doc-item-value">${escHtml(item.value)}</p>
          ${quoteHTML}
        </div>
      `;
    }

    // Deliverable (checklist style)
    if (sectionId === 'deliverables') {
      return `
        <div class="doc-item checklist-item ${statusClass}" data-status="${item.status}" data-section="${escHtml(sectionId)}">
          <span class="checklist-check" aria-hidden="true">✓</span>
          <div class="checklist-body">
            <div class="doc-item-label-row">
              <span class="doc-item-label">${escHtml(item.label)}</span>
              <span class="source-badge ${sourceBadgeClass}">${escHtml(sourceBadgeLabel)}</span>
            </div>
            <p class="doc-item-value">${escHtml(item.value)}</p>
            ${quoteHTML}
          </div>
        </div>
      `;
    }

    // Standard confirmed item
    return `
      <div class="doc-item ${statusClass}" data-status="${item.status}" data-section="${escHtml(sectionId)}">
        <div class="doc-item-label-row">
          <span class="doc-item-label">${escHtml(item.label)}</span>
          <span class="source-badge ${sourceBadgeClass}">${escHtml(sourceBadgeLabel)}</span>
        </div>
        <p class="doc-item-value">${escHtml(item.value)}</p>
        ${quoteHTML}
      </div>
    `;
  }

  // ── Plain text generation ─────────────────────────────────────────────────

  function buildPlainText(briefData) {
    if (!briefData) return '';

    const now     = new Date();
    const dateStr = now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    const lines   = [];
    const SEP_HEAVY = '═'.repeat(60);
    const SEP_LIGHT = '─'.repeat(60);

    lines.push('THILIX BRIEFREADY — FINAL PROJECT BRIEF');
    lines.push(SEP_LIGHT);
    lines.push('');
    lines.push(`Project:  ${briefData.title}`);
    lines.push(`Category: ${briefData.category}`);
    lines.push(`Status:   ${getReadinessLabel(briefData.readiness)}`);
    lines.push(`Date:     ${dateStr}`);
    lines.push('');
    lines.push(briefData.summary);
    lines.push('');
    lines.push(SEP_HEAVY);
    lines.push('');

    for (const section of briefData.sections) {
      lines.push(section.title.toUpperCase());
      lines.push('');

      for (const item of section.items) {
        if (item.status === 'contradictory') {
          lines.push(`  ⚡ [CONTRADICTION] ${item.label}`);
          lines.push(`     ${item.value}`);
        } else if (item.status === 'missing' || (section.id === 'pending' && item.status !== 'confirmed')) {
          const priorityTag = item.priority ? ` [${capitalise(item.priority)} priority]` : '';
          lines.push(`  ! ${item.label}${priorityTag}: To be confirmed`);
          if (item.value && item.value !== 'To be confirmed' && item.value !== 'Not specified — To be confirmed') {
            lines.push(`    Note: ${item.value}`);
          }
        } else if (item.status === 'excluded') {
          lines.push(`  ✕ ${item.label}: ${item.value}`);
        } else {
          lines.push(`  • ${item.label}: ${item.value}`);
          if (item.sourceQuote) {
            lines.push(`    Source: "${item.sourceQuote}"`);
          }
          if (item.source === 'clarification') {
            lines.push(`    [Clarified]`);
          }
        }
        lines.push('');
      }

      lines.push(SEP_LIGHT);
      lines.push('');
    }

    lines.push('Generated by THILIX BriefReady — Understand. Clarify. Create.');
    lines.push(dateStr);

    return lines.join('\n');
  }

  // ── Event listeners ───────────────────────────────────────────────────────

  function attachEventListeners() {
    // Back to clarification
    document.getElementById('btn-back-clarification')?.addEventListener('click', () => {
      if (typeof UI !== 'undefined') UI.switchView('clarification');
    });

    // Regenerate
    document.getElementById('btn-regenerate')?.addEventListener('click', handleRegenerate);

    // Copy
    document.getElementById('btn-copy')?.addEventListener('click', handleCopy);

    // Print
    document.getElementById('btn-print')?.addEventListener('click', handlePrint);

    // Reset
    document.getElementById('btn-final-reset')?.addEventListener('click', () => {
      const editor = document.getElementById('final-brief-editor');
      if (editor) {
        editor.value = state.originalPlainText;
        state.edited = false;
        const badge = document.getElementById('final-edited-badge');
        if (badge) badge.style.display = 'none';
      }
    });

    // Track edits in textarea
    const editor = document.getElementById('final-brief-editor');
    if (editor) {
      editor.addEventListener('input', () => {
        state.edited = true;
        const badge = document.getElementById('final-edited-badge');
        if (badge) badge.style.display = 'inline-flex';
      });
    }

    // Source quote toggles
    document.querySelectorAll('.source-quote-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetId = btn.dataset.quoteTarget;
        const body = document.getElementById(targetId);
        if (!body) return;
        const isOpen = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!isOpen));
        body.style.display = isOpen ? 'none' : 'block';
        const icon = btn.querySelector('.quote-toggle-icon');
        if (icon) icon.textContent = isOpen ? '›' : '‹';
      });
    });
  }

  function handleRegenerate() {
    if (!state.analysisResult) return;
    state.briefData = FinalBriefGenerator.generate(state.analysisResult, state.questions);
    state.plainText = buildPlainText(state.briefData);
    state.originalPlainText = state.plainText;
    state.edited = false;
    render();

    // Flash feedback
    const btn = document.getElementById('btn-regenerate');
    if (btn) {
      const orig = btn.innerHTML;
      btn.innerHTML = '✓ Regenerated';
      setTimeout(() => { btn.innerHTML = orig; }, 1800);
    }
  }

  function handleCopy() {
    const editor = document.getElementById('final-brief-editor');
    const text = editor ? editor.value : state.plainText;

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(() => flashCopyBtn('✓ Copied!')).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      flashCopyBtn('✓ Copied!');
    } catch (e) {
      flashCopyBtn('Copy failed');
    }
    document.body.removeChild(ta);
  }

  function flashCopyBtn(label) {
    const btn = document.getElementById('btn-copy');
    if (!btn) return;
    const orig = btn.textContent;
    btn.textContent = label;
    setTimeout(() => { btn.textContent = orig; }, 2000);
  }

  function handlePrint() {
    window.print();
  }

  // ── Utility ───────────────────────────────────────────────────────────────

  function getReadinessLabel(readiness) {
    switch (readiness) {
      case 'ready':       return 'Ready for Sign-Off';
      case 'needs_review': return 'Needs Review';
      case 'incomplete':  return 'Incomplete — Action Required';
      default:            return 'Status Unknown';
    }
  }

  function getReadinessIcon(readiness) {
    switch (readiness) {
      case 'ready':        return '✓';
      case 'needs_review': return '◔';
      case 'incomplete':   return '⚠';
      default:             return '?';
    }
  }

  function getSourceBadgeClass(source) {
    switch (source) {
      case 'original':      return 'source-badge-original';
      case 'clarification': return 'source-badge-clarification';
      default:              return 'source-badge-pending';
    }
  }

  function getSourceBadgeLabel(source) {
    switch (source) {
      case 'original':      return 'Original';
      case 'clarification': return 'Clarified';
      default:              return 'Generated';
    }
  }

  function getStatusClass(status) {
    switch (status) {
      case 'confirmed':     return 'item-confirmed';
      case 'unclear':       return 'item-unclear';
      case 'missing':       return 'item-missing';
      case 'excluded':      return 'item-excluded';
      case 'contradictory': return 'item-contradictory';
      default:              return '';
    }
  }

  function capitalise(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function escHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  return { init, refresh };

})();
