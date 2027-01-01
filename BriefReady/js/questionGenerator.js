/**
 * questionGenerator.js
 * Converts Stage 1 unclear/missing findings into a prioritised list
 * of clarification questions. Never generates duplicate questions or
 * questions for information already confirmed.
 *
 * Each question object:
 * {
 *   id:           string          — unique stable identifier
 *   text:         string          — the question to display
 *   why:          string          — why this matters
 *   priority:     'high'|'medium'|'low'
 *   sourceType:   'unclear'|'missing'
 *   sourceFinding: object         — the Stage 1 finding that triggered this
 *   status:       'unanswered'    — initial state
 *   answer:       null
 *   processedAnswer: null
 *   followUp:     null
 * }
 */

const QuestionGenerator = (() => {

  // ---------------------------------------------------------------------------
  // Question templates indexed by finding ID
  // Each entry: { text, why, priority }
  // ---------------------------------------------------------------------------

  const QUESTION_TEMPLATES = {

    // ── Universal ─────────────────────────────────────────────────────────────

    timeline: {
      text: 'What is the expected project deadline or delivery date?',
      why: 'A confirmed deadline is needed to plan the work schedule and set client expectations.',
      priority: 'high'
    },
    deadline: {
      text: 'Can you provide a specific project deadline? A vague timeframe was mentioned — an exact date helps planning.',
      why: 'Vague deadlines ("soon", "quickly") cannot be used for scheduling. An exact date prevents misaligned expectations.',
      priority: 'high'
    },
    budget: {
      text: 'What is the total budget for this project?',
      why: 'Knowing the budget helps scope the work appropriately and prevents surprises during negotiation.',
      priority: 'high'
    },
    revisions: {
      text: 'How many rounds of revisions are included in the scope?',
      why: 'Agreeing on revision rounds protects both parties and defines the boundaries of the work.',
      priority: 'medium'
    },

    // ── Website ───────────────────────────────────────────────────────────────

    page_count: {
      text: 'How many pages does the website need?',
      why: 'The page count is the primary driver of scope, effort, and cost for a website project.',
      priority: 'high'
    },
    content_responsibility: {
      text: 'Will the client provide the website content (text, images, and other media), or is content creation part of this project?',
      why: 'Content responsibility affects both scope and timeline significantly.',
      priority: 'high'
    },
    hosting_domain: {
      text: 'Does the client already have web hosting and a domain name, or does that need to be arranged?',
      why: 'Hosting and domain setup can add time and cost if not already in place.',
      priority: 'medium'
    },
    brand_assets: {
      text: 'Will the client provide existing brand assets such as a logo, colour palette, and typography guidelines?',
      why: 'Design work cannot begin properly without brand assets. If they do not exist, they need to be created first.',
      priority: 'high'
    },
    responsive: {
      text: 'Should the website be fully responsive and optimised for mobile devices?',
      why: 'Mobile responsiveness is now standard, but confirming it prevents scope disagreements.',
      priority: 'medium'
    },
    design_style: {
      text: 'Can the client share any design references, mood boards, or examples of websites they admire? What specific visual direction should the design take?',
      why: 'Vague descriptors like "modern" or "clean" mean different things to different people. References remove ambiguity.',
      priority: 'high'
    },
    online_booking: {
      text: 'Should online booking or appointment scheduling be included? If so, what type of bookings does the client need to manage?',
      why: 'Booking systems add significant complexity and may require third-party integrations.',
      priority: 'medium'
    },
    cms: {
      text: 'Does the client need to update the website content themselves? If so, which content management system is preferred?',
      why: 'A CMS requirement changes the technology stack and significantly increases development scope.',
      priority: 'medium'
    },

    // ── Mobile Application ────────────────────────────────────────────────────

    platform: {
      text: 'Which platforms does the application need to support — iOS, Android, or both?',
      why: 'The target platform determines the technology stack, development time, and submission requirements.',
      priority: 'high'
    },
    auth: {
      text: 'What type of user authentication is required? For example: email/password, social login, or phone number?',
      why: 'Authentication method affects architecture, security requirements, and third-party dependencies.',
      priority: 'high'
    },
    backend: {
      text: 'Does the application require a backend server or API? Is there an existing backend, or does one need to be built?',
      why: 'Backend requirements are a major scope factor. Without clarity, the project architecture cannot be planned.',
      priority: 'high'
    },
    monetisation: {
      text: 'Will the application be free, paid, or subscription-based? Are in-app purchases planned?',
      why: 'Monetisation affects app store requirements, payment integration needs, and development complexity.',
      priority: 'medium'
    },
    push_notifications: {
      text: 'Are push notifications required? If so, what types of notifications should be sent?',
      why: 'Push notifications require additional backend infrastructure and device permission handling.',
      priority: 'medium'
    },

    // ── Logo and Branding ─────────────────────────────────────────────────────

    brand_personality: {
      text: 'How would you describe the brand\'s personality, values, and the impression it should make on its audience?',
      why: 'Brand personality guides the entire creative direction and should be agreed before design begins.',
      priority: 'high'
    },
    colour_preference: {
      text: 'Are there any preferred colours, colours to avoid, or an existing colour palette to work within?',
      why: 'Colour preferences are fundamental to brand identity design.',
      priority: 'high'
    },
    file_formats: {
      text: 'Which file formats are required for the final deliverables? For example: AI, PDF, SVG, PNG, EPS?',
      why: 'Delivery formats affect software requirements and the production workflow.',
      priority: 'medium'
    },
    concepts: {
      text: 'How many initial design concepts should be presented for review?',
      why: 'The number of concepts defines the scope of the initial design exploration phase.',
      priority: 'medium'
    },
    brand_guide: {
      text: 'Will a brand guidelines document be required alongside the logo? If so, what should it cover?',
      why: 'Brand guidelines are a separate deliverable with significant additional scope.',
      priority: 'medium'
    },

    // ── Graphic Design ────────────────────────────────────────────────────────

    dimensions: {
      text: 'What are the required dimensions or specifications for the design? For example: print size, pixel dimensions, or canvas size?',
      why: 'Dimensions must be confirmed before design work starts to avoid unusable output.',
      priority: 'high'
    },
    variations: {
      text: 'How many design variations or versions are required?',
      why: 'The number of variations directly affects scope and effort.',
      priority: 'medium'
    },

    // ── UI/UX ─────────────────────────────────────────────────────────────────

    screens: {
      text: 'How many screens or distinct views need to be designed?',
      why: 'The number of screens is the primary measure of scope for a UI/UX project.',
      priority: 'high'
    },
    design_system: {
      text: 'Is there an existing design system or component library to follow, or will one need to be created?',
      why: 'Building from an existing design system is far faster than creating one from scratch.',
      priority: 'medium'
    },
    prototype: {
      text: 'Are static mockups required, or should the designs be delivered as interactive prototypes?',
      why: 'Interactive prototypes require significantly more time and a different toolset.',
      priority: 'medium'
    },

    // ── Video Editing ─────────────────────────────────────────────────────────

    footage_format: {
      text: 'In what format and resolution will the source footage be provided?',
      why: 'Source footage format affects software compatibility and the editing workflow.',
      priority: 'high'
    },
    output_format: {
      text: 'What output format and resolution are required for the final videos? For example: MP4, 1080p, 4K?',
      why: 'Delivery specifications must be confirmed upfront to avoid re-rendering work.',
      priority: 'high'
    },
    music_rights: {
      text: 'Will the client provide licensed background music, or does appropriate music need to be sourced?',
      why: 'Background music requires either client-provided audio or licensed tracks to avoid copyright issues.',
      priority: 'medium'
    },
    video_duration: {
      text: 'What is the exact expected duration for each video? An approximate duration was mentioned — can a specific length in seconds be confirmed?',
      why: 'Video duration directly affects editing time and content planning.',
      priority: 'high'
    },

    // ── Animation ─────────────────────────────────────────────────────────────

    duration: {
      text: 'What is the total length of the animation?',
      why: 'Animation length is the primary driver of production time and cost.',
      priority: 'high'
    },
    style: {
      text: 'What animation style is required — 2D, 3D, motion graphics, character animation, or something else?',
      why: 'Different animation styles require entirely different tools, skills, and timelines.',
      priority: 'high'
    },
    voiceover: {
      text: 'Will a voiceover or narration be included? If so, who provides the voice and script?',
      why: 'Voiceovers require additional production steps and may affect the animation timeline.',
      priority: 'medium'
    },

    // ── Content Writing ───────────────────────────────────────────────────────

    word_count: {
      text: 'What is the expected word count per piece of content?',
      why: 'Word count defines the scope of each writing assignment and is needed for accurate pricing.',
      priority: 'high'
    },
    tone_voice: {
      text: 'What tone of voice should the content use? For example: formal, conversational, technical, or inspirational?',
      why: 'Tone of voice is fundamental to content quality and brand consistency.',
      priority: 'high'
    },
    seo_keywords: {
      text: 'Are specific keywords or SEO requirements included? If so, please provide the target keywords.',
      why: 'SEO requirements change the writing approach and add research to the scope.',
      priority: 'medium'
    },
    references: {
      text: 'Will the client provide reference sources, data, or materials to support the content?',
      why: 'Factual content requires agreed source materials to ensure accuracy.',
      priority: 'medium'
    },

    // ── Digital Marketing ─────────────────────────────────────────────────────

    target_audience: {
      text: 'Who is the target audience for this campaign? Please describe demographics, interests, and locations.',
      why: 'Target audience definition is essential before any campaign strategy can be developed.',
      priority: 'high'
    },
    ad_budget: {
      text: 'What is the total media spend budget for paid advertising?',
      why: 'The advertising budget determines campaign reach and the platforms that are viable.',
      priority: 'high'
    },
    kpis: {
      text: 'What does success look like for this campaign? What KPIs or metrics will be used to measure results?',
      why: 'Clear KPIs make it possible to evaluate and report on campaign performance.',
      priority: 'medium'
    },
    channels: {
      text: 'Which marketing channels should the campaign run on?',
      why: 'Each platform has different formats, audiences, and cost structures.',
      priority: 'high'
    },

    // ── Social Media ──────────────────────────────────────────────────────────

    platforms: {
      text: 'Which social media platforms need to be managed?',
      why: 'Each platform requires different content formats and posting strategies.',
      priority: 'high'
    },
    post_frequency: {
      text: 'How many posts per week or month are expected across each platform?',
      why: 'Posting frequency determines the workload and should be agreed upfront.',
      priority: 'high'
    },
    content_creation: {
      text: 'Does the scope include creating original content, or only scheduling and managing existing posts?',
      why: 'Content creation adds significant scope compared to scheduling alone.',
      priority: 'high'
    },

    // ── Data Analysis ─────────────────────────────────────────────────────────

    dataset: {
      text: 'What dataset will be provided, and in what format? How large is the data?',
      why: 'The analysis cannot begin without confirmed access to the data.',
      priority: 'high'
    },
    tools: {
      text: 'Are there preferred tools or software for the analysis? For example: Excel, Python, Tableau, or Power BI?',
      why: 'Tool preference affects compatibility with the client\'s systems and the analyst\'s workflow.',
      priority: 'medium'
    },
    analysis_scope: {
      text: 'What specific analysis is needed? What questions should the data answer?',
      why: 'Without a defined analytical scope, the output may not address the actual business need.',
      priority: 'high'
    },

    // ── Software Development ──────────────────────────────────────────────────

    tech_stack: {
      text: 'Are there preferred technologies, languages, or frameworks for the project?',
      why: 'Technology choices affect compatibility with existing systems and long-term maintainability.',
      priority: 'medium'
    },
    integrations: {
      text: 'Are there any third-party services or APIs that need to be integrated?',
      why: 'Integrations add complexity and may require additional licences or access credentials.',
      priority: 'medium'
    },
    security: {
      text: 'What security or data protection requirements apply to this project?',
      why: 'Security requirements affect architecture, compliance obligations, and testing scope.',
      priority: 'medium'
    },
    scalability: {
      text: 'What is the expected user volume, and are there specific performance or scalability requirements?',
      why: 'Scalability expectations affect infrastructure choices and add significant engineering scope.',
      priority: 'medium'
    },

    // ── Presentation ──────────────────────────────────────────────────────────

    slide_count: {
      text: 'How many slides are required, and what sections should the presentation cover?',
      why: 'Slide count and content structure define the scope of the design work.',
      priority: 'high'
    },
    content: {
      text: 'Will the client provide the presentation content and copy, or is copywriting part of this project?',
      why: 'Content provision significantly affects timeline and scope.',
      priority: 'high'
    },

    // ── Consulting ────────────────────────────────────────────────────────────

    scope: {
      text: 'What is the specific scope and depth of the research or consulting engagement?',
      why: 'Without defined scope, the project boundaries are unclear and costs unpredictable.',
      priority: 'high'
    },
    deliverables: {
      text: 'What deliverables are expected at the end of the project? For example: a report, a presentation, or strategic recommendations?',
      why: 'Defining deliverables upfront prevents scope disagreements at completion.',
      priority: 'high'
    },
    data_access: {
      text: 'What information, data, or internal resources will be made available to support the work?',
      why: 'Access to relevant information is essential for accurate consulting or research outcomes.',
      priority: 'medium'
    },

    // ── E-Commerce ────────────────────────────────────────────────────────────

    product_count: {
      text: 'How many products will be listed in the store initially?',
      why: 'Product volume affects catalogue setup time and data import complexity.',
      priority: 'medium'
    },
    payment_gateway: {
      text: 'Which payment gateway should be integrated? For example: Stripe, PayPal, or Razorpay?',
      why: 'Payment gateway selection affects integration complexity and transaction fees.',
      priority: 'high'
    },
    shipping: {
      text: 'Are there specific shipping or delivery rules that need to be configured?',
      why: 'Complex shipping rules add scope to the e-commerce setup.',
      priority: 'medium'
    },

    // ── Vague design style (fallback) ─────────────────────────────────────────
    design_style_vague: {
      text: 'Can you clarify the design direction? Vague terms like "modern" or "professional" mean different things. Can the client share specific references or examples?',
      why: 'Subjective style descriptors need to be translated into concrete visual direction before design work starts.',
      priority: 'high'
    },

    // ── Contradiction fallback ─────────────────────────────────────────────────
    contradiction: {
      text: 'There appears to be a conflicting requirement in the original request. Can you confirm the correct version?',
      why: 'Contradictory requirements cannot both be satisfied. The correct version must be confirmed before work begins.',
      priority: 'high'
    },
  };

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Generate a prioritised list of clarification questions from Stage 1 findings.
   *
   * @param {object} analysisResult — full result from Analyzer.analyse()
   * @returns {Array<QuestionObject>}
   */
  function generate(analysisResult) {
    const { findings, domain } = analysisResult;
    const { unclear, missing } = findings;

    const questions = [];
    const usedIds = new Set();

    // ── From unclear findings ────────────────────────────────────────────────
    for (const finding of unclear) {
      const q = buildQuestionForFinding(finding, 'unclear', usedIds, analysisResult);
      if (q) questions.push(q);
    }

    // ── From missing findings ────────────────────────────────────────────────
    for (const finding of missing) {
      const q = buildQuestionForFinding(finding, 'missing', usedIds, analysisResult);
      if (q) questions.push(q);
    }

    // ── Implied questions from confirmed findings ────────────────────────────
    // When a finding implies a domain not detected by domain detection
    addImpliedQuestions(findings.confirmed, usedIds, questions, analysisResult);

    // ── Sort by priority ─────────────────────────────────────────────────────
    const ORDER = { high: 0, medium: 1, low: 2 };
    questions.sort((a, b) => ORDER[a.priority] - ORDER[b.priority]);

    return questions;
  }

  /**
   * Add questions implied by confirmed findings that the missing detector
   * might have missed due to domain mismatch.
   */
  function addImpliedQuestions(confirmed, usedIds, questions, analysisResult) {
    // If food_delivery or mobile-specific features are confirmed but platform
    // question wasn't generated (because domain is software_dev), add it.
    const mobileImpliers = ['food_delivery', 'push_notifications', 'user_registration', 'shopping_cart'];
    const hasMobileFeature = confirmed.some(f => mobileImpliers.includes(f.id));
    const domainId = analysisResult.domain.primary?.id;

    if (hasMobileFeature && domainId !== 'mobile_app' && !usedIds.has('q_platform')) {
      const fakeFinding = {
        id: 'platform',
        label: 'Target Platform',
        reason: 'The target platform determines the technology stack and development effort.'
      };
      usedIds.add('q_platform');
      questions.push({
        id: 'q_platform',
        text: QUESTION_TEMPLATES.platform.text,
        why: QUESTION_TEMPLATES.platform.why,
        priority: 'high',
        sourceType: 'missing',
        sourceFinding: fakeFinding,
        status: 'unanswered',
        answer: null,
        processedAnswer: null,
        followUp: null,
      });
    }
  }

  /**
   * Build a single question object for a finding.
   * Returns null if no suitable template exists or the question is a duplicate.
   */
  function buildQuestionForFinding(finding, sourceType, usedIds, analysisResult) {
    const findingId = finding.id;

    // Contradiction findings get a special question
    if (finding.type === 'contradiction') {
      const qId = `q_contradiction_${findingId}`;
      if (usedIds.has(qId)) return null;
      usedIds.add(qId);

      return {
        id: qId,
        text: `There is a conflicting requirement in the original request: "${finding.explanation || finding.text}". Which version is correct?`,
        why: 'Contradictory requirements cannot both be satisfied. The correct version must be confirmed before work begins.',
        priority: 'high',
        sourceType,
        sourceFinding: finding,
        status: 'unanswered',
        answer: null,
        processedAnswer: null,
        followUp: null,
      };
    }

    // Look up template
    let template = QUESTION_TEMPLATES[findingId];

    // Fallback for design_style that was flagged as vague
    if (!template && finding.id === 'design_style') {
      template = QUESTION_TEMPLATES['design_style_vague'];
    }

    // Fallback: generate a generic question from the finding label
    if (!template) {
      template = {
        text: `Please provide more detail about: ${finding.label}`,
        why: finding.reason || `Further information about "${finding.label}" is needed to complete the project brief.`,
        priority: sourceType === 'missing' ? 'medium' : 'high'
      };
    }

    // Avoid duplicate question IDs
    const qId = `q_${findingId}`;
    if (usedIds.has(qId)) return null;
    usedIds.add(qId);

    return {
      id: qId,
      text: template.text,
      why: template.why,
      priority: template.priority,
      sourceType,
      sourceFinding: finding,
      status: 'unanswered',
      answer: null,
      processedAnswer: null,
      followUp: null,
    };
  }

  return { generate };

})();
