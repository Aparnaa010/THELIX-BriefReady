/**
 * ui.js
 * Handles all DOM rendering and user interaction.
 * Keeps UI logic strictly separate from analysis logic.
 */

const UI = (() => {

  // ── State ────────────────────────────────────────────────────────────────
  let currentResult = null;
  let briefEdited = false;
  let originalBriefContent = '';

  // ── DOM References ───────────────────────────────────────────────────────
  const els = {};

  function init() {
    // Cache elements
    els.input        = document.getElementById('client-input');
    els.charCounter  = document.getElementById('char-counter');
    els.analyseBtn   = document.getElementById('btn-analyse');
    els.clearBtn     = document.getElementById('btn-clear');
    els.exampleBtn   = document.getElementById('btn-example');
    els.resultsPanel = document.getElementById('results-panel');
    els.emptyState   = document.getElementById('empty-state');
    els.loadingState = document.getElementById('loading-state');
    els.analysisOutput = document.getElementById('analysis-output');
    els.navItems     = document.querySelectorAll('.nav-item');
    els.views        = document.querySelectorAll('.view');
    els.briefEditor  = document.getElementById('brief-editor');
    els.briefSaveBtn = document.getElementById('brief-save');
    els.briefResetBtn = document.getElementById('brief-reset');
    els.briefEditedBadge = document.getElementById('brief-edited-badge');
    els.summaryBar   = document.getElementById('summary-bar');
    els.domainBadge  = document.getElementById('domain-badge');
    els.vagueWarning = document.getElementById('vague-warning');

    // Bind events
    els.input.addEventListener('input', onInputChange);
    els.analyseBtn.addEventListener('click', runAnalysis);
    els.clearBtn.addEventListener('click', clearInput);
    els.exampleBtn.addEventListener('click', loadExample);

    if (els.briefSaveBtn) {
      els.briefSaveBtn.addEventListener('click', saveBriefEdits);
    }
    if (els.briefResetBtn) {
      els.briefResetBtn.addEventListener('click', resetBrief);
    }
    if (els.briefEditor) {
      els.briefEditor.addEventListener('input', onBriefEdit);
    }

    // Sidebar navigation
    els.navItems.forEach(item => {
      item.addEventListener('click', () => {
        const target = item.dataset.view;
        switchView(target);
      });
    });

    // Example selector
    const exampleSelect = document.getElementById('example-select');
    if (exampleSelect) {
      exampleSelect.addEventListener('change', () => {
        const val = exampleSelect.value;
        if (val) {
          els.input.value = EXAMPLES[val] || '';
          onInputChange();
          exampleSelect.value = '';
        }
      });
    }

    // Keyboard shortcut: Ctrl+Enter to analyse
    els.input.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        runAnalysis();
      }
    });

    updateCharCounter();
  }

  // ── Input handling ───────────────────────────────────────────────────────

  function onInputChange() {
    updateCharCounter();
    // Clear results when input changes significantly
  }

  function updateCharCounter() {
    const len = els.input ? els.input.value.length : 0;
    if (els.charCounter) {
      els.charCounter.textContent = `${len.toLocaleString()} character${len !== 1 ? 's' : ''}`;
      els.charCounter.classList.toggle('counter-warning', len > 5000);
    }
  }

  function clearInput() {
    els.input.value = '';
    updateCharCounter();
    showEmptyState();
    currentResult = null;
  }

  function loadExample() {
    const exampleSelect = document.getElementById('example-select');
    if (exampleSelect) {
      // Toggle the dropdown
      exampleSelect.style.display = exampleSelect.style.display === 'none' ? 'block' : 'none';
      return;
    }
    // Fallback: load first example
    els.input.value = EXAMPLES.website;
    onInputChange();
  }

  // ── Analysis runner ──────────────────────────────────────────────────────

  function runAnalysis() {
    const text = els.input ? els.input.value.trim() : '';

    if (!text) {
      showInputError('Please enter a client request before analysing.');
      return;
    }

    showLoadingState();

    // Use setTimeout to allow the loading state to render
    setTimeout(() => {
      try {
        const result = Analyzer.analyse(text);
        currentResult = result;
        originalBriefContent = result.brief || '';
        briefEdited = false;
        renderResults(result);
      } catch (err) {
        console.error('Analysis error:', err);
        showErrorState(err.message);
      }
    }, 150);
  }

  // ── State transitions ────────────────────────────────────────────────────

  function showEmptyState() {
    if (els.emptyState) els.emptyState.style.display = 'flex';
    if (els.loadingState) els.loadingState.style.display = 'none';
    if (els.analysisOutput) els.analysisOutput.style.display = 'none';
  }

  function showLoadingState() {
    if (els.emptyState) els.emptyState.style.display = 'none';
    if (els.loadingState) els.loadingState.style.display = 'flex';
    if (els.analysisOutput) els.analysisOutput.style.display = 'none';
  }

  function showErrorState(message) {
    if (els.emptyState) els.emptyState.style.display = 'none';
    if (els.loadingState) els.loadingState.style.display = 'none';
    if (els.analysisOutput) {
      els.analysisOutput.style.display = 'block';
      els.analysisOutput.innerHTML = `
        <div class="error-state">
          <div class="error-icon">⚠</div>
          <h3>Analysis Error</h3>
          <p>${escapeHtml(message)}</p>
        </div>
      `;
    }
  }

  function showInputError(message) {
    const existing = document.querySelector('.input-error-msg');
    if (existing) existing.remove();

    const msg = document.createElement('div');
    msg.className = 'input-error-msg';
    msg.textContent = message;
    els.input.parentNode.appendChild(msg);
    els.input.classList.add('input-error');

    setTimeout(() => {
      msg.remove();
      els.input.classList.remove('input-error');
    }, 3000);
  }

  // ── Results rendering ─────────────────────────────────────────────────────

  function renderResults(result) {
    if (els.emptyState) els.emptyState.style.display = 'none';
    if (els.loadingState) els.loadingState.style.display = 'none';
    if (els.analysisOutput) els.analysisOutput.style.display = 'block';

    const { findings, summary, domain, isVagueInput } = result;

    // Render summary bar
    renderSummaryBar(summary);

    // Render domain badge
    renderDomainBadge(domain);

    // Vague input warning
    renderVagueWarning(isVagueInput, result);

    // Build full output HTML
    const html = buildResultsHTML(result);
    els.analysisOutput.innerHTML = html;

    // Re-attach summary bar and domain badge (they're inside analysisOutput)
    attachFindingExpanders();

    // Populate brief editor
    if (els.briefEditor) {
      els.briefEditor.value = result.brief || '';
      if (els.briefEditedBadge) els.briefEditedBadge.style.display = 'none';
    }
  }

  function renderSummaryBar(summary) {
    if (!els.summaryBar) return;
    els.summaryBar.innerHTML = `
      <div class="summary-pill pill-confirmed">
        <span class="pill-count">${summary.confirmedCount}</span>
        <span class="pill-label">Confirmed</span>
      </div>
      <div class="summary-pill pill-unclear">
        <span class="pill-count">${summary.unclearCount}</span>
        <span class="pill-label">Unclear</span>
      </div>
      <div class="summary-pill pill-missing">
        <span class="pill-count">${summary.missingCount}</span>
        <span class="pill-label">Missing</span>
      </div>
      <div class="summary-pill pill-excluded">
        <span class="pill-count">${summary.excludedCount}</span>
        <span class="pill-label">Excluded</span>
      </div>
    `;
    els.summaryBar.style.display = 'flex';
  }

  function renderDomainBadge(domain) {
    if (!els.domainBadge) return;
    if (domain.primary) {
      els.domainBadge.textContent = domain.primary.label;
      els.domainBadge.style.display = 'inline-flex';
    } else {
      els.domainBadge.textContent = 'General Project';
      els.domainBadge.style.display = 'inline-flex';
    }
  }

  function renderVagueWarning(isVague, result) {
    if (!els.vagueWarning) return;
    if (isVague) {
      els.vagueWarning.style.display = 'flex';
      els.vagueWarning.innerHTML = `
        <span class="vague-icon">⚠</span>
        <div>
          <strong>Insufficient Project Definition</strong>
          <p>The request lacks enough detail to generate a reliable analysis. The identified requirements are limited to what was explicitly stated. Ask the client for a more detailed brief before proceeding.</p>
        </div>
      `;
    } else {
      els.vagueWarning.style.display = 'none';
    }
  }

  function buildResultsHTML(result) {
    const { findings, domain, isVagueInput } = result;
    const parts = [];

    // Analysis header
    parts.push(`
      <div class="analysis-header">
        <div class="analysis-meta">
          <div class="domain-badge-inline" id="domain-badge-inline">
            ${domain.primary ? escapeHtml(domain.primary.label) : 'General Project'}
          </div>
          ${isVagueInput ? '<div class="vague-badge">⚠ Vague Input</div>' : ''}
        </div>
        <div class="summary-pills" id="summary-pills-inline">
          ${buildSummaryPillsHTML(result.summary)}
        </div>
      </div>
    `);

    // Vague warning (inline)
    if (isVagueInput) {
      parts.push(`
        <div class="vague-warning-card">
          <div class="vague-warning-icon">⚠</div>
          <div class="vague-warning-content">
            <strong>Insufficient Project Definition</strong>
            <p>The request lacks enough detail to generate a reliable analysis. Results are limited to what was explicitly stated. Request a more detailed brief from the client.</p>
          </div>
        </div>
      `);
    }

    // Confirmed findings
    parts.push(buildFindingsSection(
      'confirmed',
      'Confirmed Requirements',
      '✓',
      'confirmed-section',
      findings.confirmed,
      'No confirmed requirements were found in this request.'
    ));

    // Unclear findings
    parts.push(buildFindingsSection(
      'unclear',
      'Unclear Requirements',
      '?',
      'unclear-section',
      findings.unclear,
      'No unclear requirements were identified.'
    ));

    // Missing information
    parts.push(buildMissingSection(findings.missing));

    // Excluded
    parts.push(buildFindingsSection(
      'excluded',
      'Explicit Exclusions',
      '✕',
      'excluded-section',
      findings.excluded,
      'No explicit exclusions were found in this request.'
    ));

    // Brief section
    parts.push(buildBriefSection(result.brief));

    // Stage 2 call-to-action
    const hasUnresolved = (result.findings.unclear.length + result.findings.missing.length) > 0;
    if (hasUnresolved) {
      parts.push(buildClarificationCTA(result));
    }

    return parts.join('');
  }

  function buildSummaryPillsHTML(summary) {
    return `
      <span class="pill pill-confirmed">${summary.confirmedCount} Confirmed</span>
      <span class="pill pill-unclear">${summary.unclearCount} Unclear</span>
      <span class="pill pill-missing">${summary.missingCount} Missing</span>
      <span class="pill pill-excluded">${summary.excludedCount} Excluded</span>
    `;
  }

  function buildFindingsSection(type, title, icon, cssClass, findings, emptyMessage) {
    const isEmpty = findings.length === 0;
    return `
      <section class="findings-section ${cssClass}">
        <div class="section-header">
          <div class="section-title-group">
            <span class="section-icon ${type}-icon">${icon}</span>
            <h3 class="section-title">${title}</h3>
          </div>
          <span class="section-count ${type}-count">${findings.length}</span>
        </div>
        <div class="findings-list">
          ${isEmpty
            ? `<div class="empty-findings"><p>${emptyMessage}</p></div>`
            : findings.map(f => buildFindingCard(f, type)).join('')
          }
        </div>
      </section>
    `;
  }

  function buildFindingCard(finding, type) {
    const hasQuotations = finding.quotations && finding.quotations.length > 0;
    const explanation = finding.explanation || '';
    const isContradiction = finding.type === 'contradiction';

    const quotationsHTML = hasQuotations
      ? `<div class="quotation-block">
           <div class="quotation-label">
             <span class="quote-icon">"</span>
             Original Client Text
           </div>
           ${finding.quotations.map(q => `
             <blockquote class="source-quote">${escapeHtml(q)}</blockquote>
           `).join('')}
         </div>`
      : type !== 'missing'
        ? `<div class="quotation-block no-quote">
             <span class="no-quote-text">Not specified in the original request.</span>
           </div>`
        : '';

    const detailBadge = finding.detail
      ? `<span class="detail-badge">${escapeHtml(finding.detail)}</span>`
      : '';

    const contradictionIcon = isContradiction
      ? `<span class="contradiction-badge">⚡ Contradiction</span>`
      : '';

    return `
      <div class="finding-card ${type}-card" data-type="${type}">
        <div class="finding-header">
          <div class="finding-title-row">
            <span class="finding-label">${escapeHtml(finding.label)}</span>
            ${detailBadge}
            ${contradictionIcon}
          </div>
          <button class="finding-expand-btn" aria-expanded="false" aria-label="Expand finding">
            <span class="expand-icon">›</span>
          </button>
        </div>
        <div class="finding-body" style="display: none;">
          ${explanation ? `<p class="finding-explanation">${escapeHtml(explanation)}</p>` : ''}
          ${quotationsHTML}
        </div>
      </div>
    `;
  }

  function buildMissingSection(missingItems) {
    const isEmpty = missingItems.length === 0;
    return `
      <section class="findings-section missing-section">
        <div class="section-header">
          <div class="section-title-group">
            <span class="section-icon missing-icon">!</span>
            <h3 class="section-title">Missing Information</h3>
          </div>
          <span class="section-count missing-count">${missingItems.length}</span>
        </div>
        <div class="findings-list">
          ${isEmpty
            ? `<div class="empty-findings"><p>No critical missing information was identified.</p></div>`
            : missingItems.map(item => buildMissingCard(item)).join('')
          }
        </div>
      </section>
    `;
  }

  function buildMissingCard(item) {
    return `
      <div class="finding-card missing-card" data-type="missing">
        <div class="finding-header">
          <div class="finding-title-row">
            <span class="finding-label">${escapeHtml(item.label)}</span>
          </div>
          <button class="finding-expand-btn" aria-expanded="false" aria-label="Expand finding">
            <span class="expand-icon">›</span>
          </button>
        </div>
        <div class="finding-body" style="display: none;">
          <p class="finding-explanation">${escapeHtml(item.reason)}</p>
          <div class="quotation-block no-quote">
            <span class="no-quote-text">Not specified in the original request.</span>
          </div>
        </div>
      </div>
    `;
  }

  function buildBriefSection(briefText) {
    return `
      <section class="brief-section">
        <div class="section-header">
          <div class="section-title-group">
            <span class="section-icon brief-icon">≡</span>
            <h3 class="section-title">Initial Draft Brief</h3>
          </div>
          <div class="brief-controls">
            <span class="brief-edited-badge" id="brief-edited-badge" style="display: none;">Edited</span>
            <button class="btn-brief btn-brief-reset" id="brief-reset" title="Reset to generated draft">Reset</button>
            <button class="btn-brief btn-brief-save" id="brief-save" title="Save current edits">Save</button>
          </div>
        </div>
        <div class="brief-editor-wrapper">
          <textarea class="brief-editor" id="brief-editor" spellcheck="true">${escapeHtml(briefText)}</textarea>
        </div>
        <p class="brief-hint">This is an editable draft. Click in the text area to make changes. Use Reset to return to the generated version.</p>
      </section>
    `;
  }

  function buildClarificationCTA(result) {
    const unclearCount  = result.findings.unclear.length;
    const missingCount  = result.findings.missing.length;
    const totalUnresolved = unclearCount + missingCount;
    return `
      <section class="cta-clarification">
        <div class="cta-inner">
          <div class="cta-icon" aria-hidden="true">💬</div>
          <div class="cta-content">
            <h3 class="cta-title">Ready for Stage 2?</h3>
            <p class="cta-text">
              There ${totalUnresolved === 1 ? 'is' : 'are'} <strong>${totalUnresolved} unresolved item${totalUnresolved !== 1 ? 's' : ''}</strong>
              (${unclearCount} unclear, ${missingCount} missing) that need clarification before the brief is complete.
            </p>
          </div>
          <button class="btn btn-primary" onclick="UI.switchView('clarification')">
            Start Clarification →
          </button>
        </div>
      </section>
    `;
  }

  // ── Interaction ──────────────────────────────────────────────────────────

  function attachFindingExpanders() {
    const cards = document.querySelectorAll('.finding-card');
    cards.forEach(card => {
      const btn = card.querySelector('.finding-expand-btn');
      const body = card.querySelector('.finding-body');
      if (!btn || !body) return;

      btn.addEventListener('click', () => {
        const isOpen = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!isOpen));
        body.style.display = isOpen ? 'none' : 'block';
        btn.querySelector('.expand-icon').textContent = isOpen ? '›' : '‹';
        card.classList.toggle('finding-card--open', !isOpen);
      });
    });

    // Re-bind brief controls
    const briefEditor = document.getElementById('brief-editor');
    const briefSave = document.getElementById('brief-save');
    const briefReset = document.getElementById('brief-reset');
    const briefEditedBadge = document.getElementById('brief-edited-badge');

    if (briefEditor) {
      briefEditor.addEventListener('input', () => {
        briefEdited = true;
        if (briefEditedBadge) briefEditedBadge.style.display = 'inline-flex';
      });
    }

    if (briefSave) {
      briefSave.addEventListener('click', () => {
        if (briefEditor && currentResult) {
          currentResult.brief = briefEditor.value;
          // Brief is already in textarea — just visual feedback
          const savedMsg = document.createElement('span');
          savedMsg.className = 'brief-saved-msg';
          savedMsg.textContent = '✓ Saved';
          briefSave.parentNode.appendChild(savedMsg);
          setTimeout(() => savedMsg.remove(), 2000);
        }
      });
    }

    if (briefReset) {
      briefReset.addEventListener('click', () => {
        if (briefEditor && originalBriefContent !== undefined) {
          briefEditor.value = originalBriefContent;
          briefEdited = false;
          if (briefEditedBadge) briefEditedBadge.style.display = 'none';
        }
      });
    }
  }

  function onBriefEdit() {
    briefEdited = true;
    if (els.briefEditedBadge) els.briefEditedBadge.style.display = 'inline-flex';
  }

  function saveBriefEdits() {
    if (els.briefEditor && currentResult) {
      currentResult.brief = els.briefEditor.value;
    }
  }

  function resetBrief() {
    if (els.briefEditor) {
      els.briefEditor.value = originalBriefContent;
      briefEdited = false;
      if (els.briefEditedBadge) els.briefEditedBadge.style.display = 'none';
    }
  }

  // ── Navigation ───────────────────────────────────────────────────────────

  function switchView(viewId) {
    els.views.forEach(v => v.classList.remove('view--active'));
    els.navItems.forEach(n => n.classList.remove('nav-item--active'));

    const targetView = document.getElementById(`view-${viewId}`);
    if (targetView) targetView.classList.add('view--active');

    const targetNav = document.querySelector(`[data-view="${viewId}"]`);
    if (targetNav) targetNav.classList.add('nav-item--active');

    // When switching to clarification, initialise or refresh Stage 2
    if (viewId === 'clarification' && typeof ClarificationUI !== 'undefined') {
      ClarificationUI.init(currentResult);
    }

    // When switching to finalise, initialise Stage 3
    if (viewId === 'finalise' && typeof FinalBriefUI !== 'undefined') {
      const s2State = (typeof ClarificationUI !== 'undefined') ? ClarificationUI.getState() : null;
      FinalBriefUI.init(currentResult, s2State ? s2State.questions : []);
    }
  }

  // ── Expose Stage 1 result to Stage 2 ─────────────────────────────────────

  function getCurrentResult() {
    return currentResult;
  }

  // ── Utility ──────────────────────────────────────────────────────────────

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  return { init, switchView, runAnalysis, getCurrentResult };

})();


// ── Example Requests ─────────────────────────────────────────────────────────

const EXAMPLES = {
  website: `We need a modern website for our bakery quickly, with a contact form. Maybe online booking too.`,

  portfolio: `Build a portfolio website with five pages, a contact form and gallery. Deliver by February 15. Budget is ₹20,000. No blog required.`,

  mobile_app: `Create a mobile application for food delivery. Include user registration, restaurant listings, cart and online payments. The design should be simple.`,

  logo: `Design a logo for my clothing brand. I prefer something minimal and premium. Give me three concepts and final files in PNG and SVG. I might need a brand guide later.`,

  video: `Edit 10 short promotional videos from the footage I will provide. Each video should be around 30 seconds. Add subtitles and background music. We need them soon.`,

  negation: `Create a five-page business website with a contact form. Do not include a blog or payment gateway.`,

  contradiction: `We need a one-page website with five separate pages for our services.`,

  vague: `I need something professional for my business. Make it attractive and finish quickly.`,

  data: `We need a data analysis report on our sales performance for the last 12 months. The data is in Excel. We want charts showing monthly trends and a summary of the top 5 products. Deliver by end of next week.`,

  presentation: `Create an investor pitch deck for our SaaS startup. We need around 15 slides covering the problem, solution, market size, business model and team. Use our brand colours (blue and white). Keep it clean and professional.`,

  marketing: `Run a digital marketing campaign for our new product launch. We need Facebook and Instagram ads. Our target audience is women aged 25-45. Budget for ads is $2,000. Campaign should run for 30 days.`,
};
