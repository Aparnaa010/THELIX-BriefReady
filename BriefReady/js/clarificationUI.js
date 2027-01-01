/**
 * clarificationUI.js
 * Renders and manages the Stage 2 Clarification Workspace.
 * Depends on: QuestionGenerator, AnswerProcessor, BriefUpdater
 * Reads from: UI.getCurrentResult() (set by Stage 1)
 */

const ClarificationUI = (() => {

  // ── Module state ─────────────────────────────────────────────────────────
  let state = {
    questions: [],          // Array of question objects
    analysisResult: null,   // Stage 1 result snapshot
    updatedBrief: '',       // Current updated brief text
    briefEdited: false,
    originalUpdatedBrief: '',
  };

  // ── Initialise ────────────────────────────────────────────────────────────

  function init(analysisResult) {
    if (!analysisResult || analysisResult.status !== 'success') {
      renderNeedsAnalysis();
      return;
    }

    state.analysisResult = analysisResult;
    state.questions = QuestionGenerator.generate(analysisResult);
    state.updatedBrief = analysisResult.brief || '';
    state.originalUpdatedBrief = state.updatedBrief;
    state.briefEdited = false;

    render();
  }

  function refresh() {
    const result = UI.getCurrentResult();
    init(result);
  }

  // ── Top-level render ──────────────────────────────────────────────────────

  function render() {
    const view = document.getElementById('view-clarification');
    if (!view) return;

    if (!state.analysisResult) {
      renderNeedsAnalysis();
      return;
    }

    if (state.questions.length === 0) {
      renderNoQuestions();
      return;
    }

    view.innerHTML = buildClarificationHTML();
    attachEventListeners();
    updateProgress();
    renderUpdatedBrief();
  }

  function renderNeedsAnalysis() {
    const view = document.getElementById('view-clarification');
    if (!view) return;
    view.innerHTML = `
      <div class="clar-topbar">
        <span class="topbar-title">Clarification Workspace</span>
      </div>
      <div class="clar-empty-state">
        <div class="clar-empty-icon">💬</div>
        <h2 class="clar-empty-title">No analysis to clarify</h2>
        <p class="clar-empty-text">Run a Stage 1 analysis first, then return here to start the clarification workflow.</p>
        <button class="btn btn-primary" onclick="UI.switchView('analysis')">Go to Analysis</button>
      </div>
    `;
  }

  function renderNoQuestions() {
    const view = document.getElementById('view-clarification');
    if (!view) return;
    const domain = state.analysisResult.domain.primary;
    view.innerHTML = `
      <div class="clar-topbar">
        <span class="topbar-title">Clarification Workspace</span>
        ${domain ? `<span class="domain-badge-inline">${escHtml(domain.label)}</span>` : ''}
      </div>
      <div class="clar-empty-state">
        <div class="clar-empty-icon">✓</div>
        <h2 class="clar-empty-title">No clarification needed</h2>
        <p class="clar-empty-text">The Stage 1 analysis found no unclear or missing information that requires clarification. The draft brief is already complete.</p>
        <button class="btn btn-primary" onclick="UI.switchView('analysis')">Back to Analysis</button>
      </div>
    `;
  }

  // ── Build full view HTML ──────────────────────────────────────────────────

  function buildClarificationHTML() {
    const domain = state.analysisResult.domain.primary;
    const totalQ = state.questions.length;
    const high   = state.questions.filter(q => q.priority === 'high').length;
    const medium = state.questions.filter(q => q.priority === 'medium').length;
    const low    = state.questions.filter(q => q.priority === 'low').length;

    return `
      <!-- Topbar -->
      <div class="clar-topbar">
        <span class="topbar-title">Clarification Workspace</span>
        <div class="clar-topbar-right">
          ${domain ? `<span class="domain-badge-inline">${escHtml(domain.label)}</span>` : ''}
          <div class="stage-progress-pills">
            <span class="stage-pill stage-pill--done">Stage 1 ✓</span>
            <span class="stage-pill stage-pill--active">Stage 2</span>
            <span class="stage-pill stage-pill--future">Stage 3</span>
          </div>
        </div>
      </div>

      <!-- Split layout -->
      <div class="clar-split">

        <!-- LEFT: Question list -->
        <div class="clar-left">
          <div class="clar-left-header">
            <div class="clar-left-title-row">
              <span class="panel-title">Clarification Questions</span>
              <span class="clar-total-badge">${totalQ}</span>
            </div>
            <div class="clar-priority-row">
              ${high   > 0 ? `<span class="priority-chip chip-high">${high} High</span>` : ''}
              ${medium > 0 ? `<span class="priority-chip chip-medium">${medium} Medium</span>` : ''}
              ${low    > 0 ? `<span class="priority-chip chip-low">${low} Low</span>` : ''}
            </div>
          </div>

          <!-- Progress bar -->
          <div class="clar-progress-section">
            <div class="clar-progress-bar-wrap">
              <div class="clar-progress-bar" id="clar-progress-bar" style="width:0%"></div>
            </div>
            <div class="clar-progress-stats" id="clar-progress-stats">
              <span>0 of ${totalQ} answered</span>
            </div>
          </div>

          <!-- Question cards -->
          <div class="clar-questions-list" id="clar-questions-list">
            ${state.questions.map((q, i) => buildQuestionCard(q, i)).join('')}
          </div>

          <!-- Action row -->
          <div class="clar-actions">
            <button class="btn btn-primary btn-analyse" id="btn-update-brief">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M15.964.686a.5.5 0 00-.65-.65L.767 5.855H.766l-.452.18a.5.5 0 00-.082.887l.41.26.001.002 4.995 3.178 1.59 2.498C8 14 8 13 8 12.5a4.5 4.5 0 015.026-4.47L15.964.686zm-1.833 1.89L6.637 10.07l-.215-.338a.5.5 0 00-.154-.154l-.338-.215 7.494-7.494 1.178-.471-.47 1.178z"/>
              </svg>
              Update Brief
            </button>
            <button class="btn btn-secondary btn-sm" id="btn-go-finalise">Generate Final Brief →</button>
            <button class="btn btn-secondary btn-sm" id="btn-back-to-analysis">← Back to Analysis</button>
          </div>
        </div>

        <!-- RIGHT: Brief preview -->
        <div class="clar-right">
          <div class="clar-right-header">
            <span class="panel-title">Updated Draft Brief</span>
            <div class="brief-controls">
              <span class="brief-edited-badge" id="clar-brief-edited-badge" style="display:none;">Edited</span>
              <button class="btn-brief btn-brief-reset" id="clar-brief-reset">Reset</button>
              <button class="btn-brief btn-brief-save" id="clar-brief-save">Save</button>
            </div>
          </div>
          <div class="clar-brief-wrapper">
            <textarea class="brief-editor clar-brief-editor" id="clar-brief-editor" spellcheck="true"></textarea>
          </div>
          <p class="brief-hint">The brief updates automatically when you click "Update Brief". You can also edit it manually.</p>
        </div>

      </div>
    `;
  }

  // ── Build individual question card ────────────────────────────────────────

  function buildQuestionCard(q, index) {
    const priorityClass = `priority-${q.priority}`;
    const priorityLabel = q.priority.charAt(0).toUpperCase() + q.priority.slice(1);
    const sourceLabel   = q.sourceType === 'missing' ? 'Missing info' : 'Unclear requirement';
    const findingLabel  = q.sourceFinding ? q.sourceFinding.label : '';

    return `
      <div class="clar-question-card ${priorityClass}" id="qcard-${escHtml(q.id)}" data-question-id="${escHtml(q.id)}">
        <div class="qcard-header">
          <div class="qcard-meta">
            <span class="priority-badge badge-${q.priority}">${priorityLabel}</span>
            <span class="source-badge">${escHtml(sourceLabel)}</span>
            ${findingLabel ? `<span class="finding-ref">${escHtml(findingLabel)}</span>` : ''}
          </div>
          <div class="qcard-status" id="qstatus-${escHtml(q.id)}">
            <span class="status-dot dot-unanswered"></span>
            <span class="status-label">Unanswered</span>
          </div>
        </div>

        <div class="qcard-body">
          <p class="qcard-question">${escHtml(q.text)}</p>
          <p class="qcard-why">${escHtml(q.why)}</p>
        </div>

        <div class="qcard-answer-area">
          <textarea
            class="qcard-textarea"
            id="qtextarea-${escHtml(q.id)}"
            placeholder="Type your answer here…"
            rows="3"
            aria-label="Answer for: ${escHtml(q.text)}"
          >${q.answer ? escHtml(q.answer) : ''}</textarea>

          <div class="qcard-feedback" id="qfeedback-${escHtml(q.id)}" style="display:none;"></div>

          <div class="qcard-controls">
            <button class="btn btn-sm btn-primary btn-answer" data-qid="${escHtml(q.id)}">
              Save Answer
            </button>
            <button class="btn btn-sm btn-ghost btn-skip" data-qid="${escHtml(q.id)}">
              Skip
            </button>
            ${q.answer ? `<button class="btn btn-sm btn-ghost btn-clear-answer" data-qid="${escHtml(q.id)}">Clear</button>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  // ── Event listeners ───────────────────────────────────────────────────────

  function attachEventListeners() {
    // Save answer buttons
    document.querySelectorAll('.btn-answer').forEach(btn => {
      btn.addEventListener('click', () => handleSaveAnswer(btn.dataset.qid));
    });

    // Skip buttons
    document.querySelectorAll('.btn-skip').forEach(btn => {
      btn.addEventListener('click', () => handleSkip(btn.dataset.qid));
    });

    // Clear answer buttons
    document.querySelectorAll('.btn-clear-answer').forEach(btn => {
      btn.addEventListener('click', () => handleClearAnswer(btn.dataset.qid));
    });

    // Textarea: save on Ctrl+Enter
    document.querySelectorAll('.qcard-textarea').forEach(ta => {
      ta.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          const card = ta.closest('[data-question-id]');
          if (card) handleSaveAnswer(card.dataset.questionId);
        }
      });
    });

    // Update brief button
    const updateBtn = document.getElementById('btn-update-brief');
    if (updateBtn) updateBtn.addEventListener('click', handleUpdateBrief);

    // Back to analysis
    const backBtn = document.getElementById('btn-back-to-analysis');
    if (backBtn) backBtn.addEventListener('click', () => UI.switchView('analysis'));

    // Generate Final Brief
    document.getElementById('btn-go-finalise')?.addEventListener('click', () => UI.switchView('finalise'));

    // Brief editor controls
    const briefEditor = document.getElementById('clar-brief-editor');
    const briefSave   = document.getElementById('clar-brief-save');
    const briefReset  = document.getElementById('clar-brief-reset');
    const editedBadge = document.getElementById('clar-brief-edited-badge');

    if (briefEditor) {
      briefEditor.addEventListener('input', () => {
        state.briefEdited = true;
        if (editedBadge) editedBadge.style.display = 'inline-flex';
      });
    }

    if (briefSave) {
      briefSave.addEventListener('click', () => {
        if (briefEditor) {
          state.updatedBrief = briefEditor.value;
          const msg = document.createElement('span');
          msg.className = 'brief-saved-msg';
          msg.textContent = '✓ Saved';
          briefSave.parentNode.appendChild(msg);
          setTimeout(() => msg.remove(), 2000);
        }
      });
    }

    if (briefReset) {
      briefReset.addEventListener('click', () => {
        if (briefEditor) {
          briefEditor.value = state.originalUpdatedBrief;
          state.briefEdited = false;
          if (editedBadge) editedBadge.style.display = 'none';
        }
      });
    }
  }

  // ── Answer handling ───────────────────────────────────────────────────────

  function handleSaveAnswer(qid) {
    const q = state.questions.find(q => q.id === qid);
    if (!q) return;

    const ta = document.getElementById(`qtextarea-${qid}`);
    if (!ta) return;

    const rawAnswer = ta.value.trim();

    if (!rawAnswer) {
      handleSkip(qid);
      return;
    }

    // Store raw answer
    q.answer = rawAnswer;

    // Process the answer
    q.processedAnswer = AnswerProcessor.process(rawAnswer, q, state.analysisResult);

    // Update card display
    updateQuestionCard(q);
    updateProgress();
  }

  function handleSkip(qid) {
    const q = state.questions.find(q => q.id === qid);
    if (!q) return;

    q.answer = null;
    q.processedAnswer = { status: 'skipped', value: null, issue: null, followUpText: null, briefEntry: null };

    updateQuestionCard(q);
    updateProgress();
  }

  function handleClearAnswer(qid) {
    const q = state.questions.find(q => q.id === qid);
    if (!q) return;

    q.answer = null;
    q.processedAnswer = null;

    // Re-render just this card
    const card = document.getElementById(`qcard-${qid}`);
    if (card) {
      card.outerHTML = buildQuestionCard(q, state.questions.indexOf(q));
      // Re-attach events for the new card
      const newCard = document.getElementById(`qcard-${qid}`);
      if (newCard) {
        newCard.querySelector('.btn-answer')?.addEventListener('click', () => handleSaveAnswer(qid));
        newCard.querySelector('.btn-skip')?.addEventListener('click',   () => handleSkip(qid));
        const ta = newCard.querySelector('.qcard-textarea');
        if (ta) {
          ta.addEventListener('keydown', e => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') handleSaveAnswer(qid);
          });
        }
      }
    }

    updateProgress();
  }

  function handleUpdateBrief() {
    const updated = BriefUpdater.generateUpdated(state.analysisResult, state.questions);
    state.updatedBrief = updated;
    state.originalUpdatedBrief = updated;
    state.briefEdited = false;

    renderUpdatedBrief();

    // Flash feedback
    const btn = document.getElementById('btn-update-brief');
    if (btn) {
      const orig = btn.innerHTML;
      btn.innerHTML = '✓ Brief Updated';
      btn.style.background = 'var(--confirmed-color)';
      setTimeout(() => {
        btn.innerHTML = orig;
        btn.style.background = '';
      }, 2000);
    }
  }

  // ── Update a single question card after answering ─────────────────────────

  function updateQuestionCard(q) {
    const statusEl   = document.getElementById(`qstatus-${q.id}`);
    const feedbackEl = document.getElementById(`qfeedback-${q.id}`);
    const card       = document.getElementById(`qcard-${q.id}`);
    if (!statusEl || !card) return;

    const pa = q.processedAnswer;
    if (!pa) return;

    // Update card border/class
    card.className = card.className.replace(/\bstatus-\w+\b/g, '').trim();
    card.classList.add(`status-${pa.status}`);

    // Update status indicator
    const statusConfig = {
      clear:         { dot: 'dot-clear',         label: 'Answered' },
      excluded:      { dot: 'dot-excluded',       label: 'Excluded' },
      contradictory: { dot: 'dot-contradictory',  label: 'Contradiction' },
      incomplete:    { dot: 'dot-incomplete',      label: 'Incomplete' },
      ambiguous:     { dot: 'dot-ambiguous',       label: 'Ambiguous' },
      skipped:       { dot: 'dot-skipped',         label: 'Skipped' },
    };
    const cfg = statusConfig[pa.status] || { dot: 'dot-unanswered', label: 'Unanswered' };
    statusEl.innerHTML = `
      <span class="status-dot ${cfg.dot}"></span>
      <span class="status-label">${cfg.label}</span>
    `;

    // Show feedback
    if (feedbackEl) {
      if (pa.status === 'clear') {
        feedbackEl.style.display = 'block';
        feedbackEl.className = 'qcard-feedback feedback-success';
        feedbackEl.innerHTML = `
          <span class="feedback-icon">✓</span>
          <div>
            <strong>Answer accepted:</strong> ${escHtml(pa.value)}
            <p class="feedback-note">This will be added to the brief when you click "Update Brief".</p>
          </div>
        `;
      } else if (pa.status === 'excluded') {
        feedbackEl.style.display = 'block';
        feedbackEl.className = 'qcard-feedback feedback-excluded';
        feedbackEl.innerHTML = `
          <span class="feedback-icon">✕</span>
          <div>
            <strong>Marked as excluded.</strong>
            <p class="feedback-note">This will be added to the exclusions section of the brief.</p>
          </div>
        `;
      } else if (pa.status === 'contradictory') {
        feedbackEl.style.display = 'block';
        feedbackEl.className = 'qcard-feedback feedback-contradiction';
        feedbackEl.innerHTML = `
          <span class="feedback-icon">⚡</span>
          <div>
            <strong>Contradiction detected:</strong>
            <p>${escHtml(pa.issue)}</p>
            ${pa.followUpText ? `<p class="feedback-followup"><strong>Please clarify:</strong> ${escHtml(pa.followUpText)}</p>` : ''}
          </div>
        `;
      } else if (pa.status === 'incomplete' || pa.status === 'ambiguous') {
        feedbackEl.style.display = 'block';
        feedbackEl.className = `qcard-feedback feedback-${pa.status}`;
        const label = pa.status === 'incomplete' ? 'Incomplete answer' : 'Ambiguous answer';
        feedbackEl.innerHTML = `
          <span class="feedback-icon">?</span>
          <div>
            <strong>${label}:</strong>
            <p>${escHtml(pa.issue)}</p>
            ${pa.followUpText ? `<p class="feedback-followup"><strong>Follow-up:</strong> ${escHtml(pa.followUpText)}</p>` : ''}
          </div>
        `;
      } else if (pa.status === 'skipped') {
        feedbackEl.style.display = 'block';
        feedbackEl.className = 'qcard-feedback feedback-skipped';
        feedbackEl.innerHTML = `
          <span class="feedback-icon">–</span>
          <span>Skipped — this field will remain "To be confirmed" in the brief.</span>
        `;
      }
    }
  }

  // ── Progress tracking ─────────────────────────────────────────────────────

  function updateProgress() {
    const total    = state.questions.length;
    const answered = state.questions.filter(q =>
      q.processedAnswer && q.processedAnswer.status !== 'skipped'
    ).length;
    const resolved = state.questions.filter(q =>
      q.processedAnswer && ['clear','excluded'].includes(q.processedAnswer.status)
    ).length;
    const skipped  = state.questions.filter(q =>
      q.processedAnswer && q.processedAnswer.status === 'skipped'
    ).length;
    const needsClarification = state.questions.filter(q =>
      q.processedAnswer && ['incomplete','ambiguous','contradictory'].includes(q.processedAnswer.status)
    ).length;
    const unanswered = total - answered - skipped;

    const pct = total > 0 ? Math.round((answered / total) * 100) : 0;

    const bar = document.getElementById('clar-progress-bar');
    if (bar) {
      bar.style.width = `${pct}%`;
      bar.className = `clar-progress-bar ${resolved === total ? 'bar-complete' : answered > 0 ? 'bar-in-progress' : ''}`;
    }

    const stats = document.getElementById('clar-progress-stats');
    if (stats) {
      stats.innerHTML = `
        <span class="${answered === total ? 'stat-complete' : ''}">${answered} of ${total} answered</span>
        ${resolved > 0 ? `<span class="stat-resolved">· ${resolved} resolved</span>` : ''}
        ${needsClarification > 0 ? `<span class="stat-needs-clarification">· ${needsClarification} need clarification</span>` : ''}
        ${skipped > 0 ? `<span class="stat-skipped">· ${skipped} skipped</span>` : ''}
      `;
    }
  }

  // ── Brief rendering ───────────────────────────────────────────────────────

  function renderUpdatedBrief() {
    const editor = document.getElementById('clar-brief-editor');
    if (!editor) return;
    editor.value = state.updatedBrief || state.analysisResult?.brief || '';

    const badge = document.getElementById('clar-brief-edited-badge');
    if (badge) badge.style.display = 'none';
    state.briefEdited = false;
  }

  // ── Utility ───────────────────────────────────────────────────────────────

  function escHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  return { init, refresh, getState: () => ({ ...state }) };

})();
