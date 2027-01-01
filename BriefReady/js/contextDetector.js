/**
 * contextDetector.js
 * Identifies the general project domain and extracts high-level context
 * from the client's message without inventing requirements.
 */

const ContextDetector = (() => {

  // ---------------------------------------------------------------------------
  // Domain definitions — keyword clusters with weights
  // ---------------------------------------------------------------------------
  const DOMAINS = [
    {
      id: 'website',
      label: 'Website Development',
      keywords: ['website', 'web site', 'webpage', 'web page', 'landing page',
                 'portfolio site', 'business site', 'company website',
                 'e-commerce site', 'ecommerce site', 'online store',
                 'blog', 'web app', 'web application'],
      weight: 2
    },
    {
      id: 'mobile_app',
      label: 'Mobile Application Development',
      keywords: ['mobile app', 'mobile application', 'ios app', 'android app',
                 'flutter', 'react native', 'smartphone app', 'phone app',
                 'app store', 'play store', 'native app',
                 'delivery app', 'food app', 'ordering app', 'booking app',
                 'ride app', 'fitness app'],
      weight: 2
    },
    {
      id: 'logo_branding',
      label: 'Logo & Branding',
      keywords: ['logo', 'brand identity', 'branding', 'brand guide',
                 'brand guidelines', 'style guide', 'brand kit',
                 'business card', 'letterhead', 'visual identity'],
      weight: 2
    },
    {
      id: 'graphic_design',
      label: 'Graphic Design',
      keywords: ['graphic design', 'design', 'poster', 'flyer', 'banner',
                 'infographic', 'illustration', 'artwork', 'print design',
                 'social media design', 'thumbnail', 'mockup'],
      weight: 1
    },
    {
      id: 'ui_ux',
      label: 'UI/UX Design',
      keywords: ['ui design', 'ux design', 'ui/ux', 'user interface',
                 'user experience', 'wireframe', 'prototype', 'figma',
                 'mockup design', 'app design', 'dashboard design'],
      weight: 2
    },
    {
      id: 'video_editing',
      label: 'Video Editing',
      keywords: ['video edit', 'video editing', 'edit video', 'footage',
                 'promotional video', 'promo video', 'reel', 'short video',
                 'youtube video', 'subtitles', 'color grading', 'motion graphics',
                 'animation video', 'explainer video'],
      weight: 2
    },
    {
      id: 'animation',
      label: 'Animation',
      keywords: ['animation', 'animated', '2d animation', '3d animation',
                 'motion design', 'after effects', 'character animation'],
      weight: 2
    },
    {
      id: 'content_writing',
      label: 'Content Writing',
      keywords: ['content writing', 'blog post', 'article', 'copywriting',
                 'copy', 'website copy', 'product description', 'press release',
                 'newsletter', 'email copy', 'script', 'write content',
                 'seo content', 'social media post'],
      weight: 2
    },
    {
      id: 'digital_marketing',
      label: 'Digital Marketing',
      keywords: ['digital marketing', 'seo', 'google ads', 'facebook ads',
                 'social media marketing', 'email marketing', 'campaign',
                 'ppc', 'sem', 'influencer', 'content strategy'],
      weight: 2
    },
    {
      id: 'social_media',
      label: 'Social Media Management',
      keywords: ['social media management', 'social media', 'instagram',
                 'facebook page', 'twitter', 'linkedin', 'tiktok',
                 'community management', 'scheduling posts', 'social strategy'],
      weight: 2
    },
    {
      id: 'data_analysis',
      label: 'Data Analysis',
      keywords: ['data analysis', 'data analytics', 'data visualisation',
                 'data visualization', 'dashboard', 'report', 'excel',
                 'spreadsheet', 'python analysis', 'statistics', 'dataset',
                 'insights', 'business intelligence', 'tableau', 'power bi'],
      weight: 2
    },
    {
      id: 'software_dev',
      label: 'Software Development',
      keywords: ['software', 'application', 'system', 'tool', 'automation',
                 'script', 'api', 'integration', 'backend', 'frontend',
                 'full stack', 'saas', 'platform', 'crm', 'erp'],
      weight: 1
    },
    {
      id: 'presentation',
      label: 'Presentation Design',
      keywords: ['presentation', 'slide deck', 'powerpoint', 'keynote',
                 'pitch deck', 'investor deck', 'slides'],
      weight: 2
    },
    {
      id: 'consulting',
      label: 'Consulting / Research',
      keywords: ['consulting', 'consultancy', 'research', 'market research',
                 'business plan', 'strategy', 'feasibility study', 'audit',
                 'analysis report', 'white paper'],
      weight: 2
    },
    {
      id: 'ecommerce',
      label: 'E-Commerce Development',
      keywords: ['ecommerce', 'e-commerce', 'online shop', 'shopify',
                 'woocommerce', 'product listings', 'shopping cart',
                 'checkout', 'payment gateway', 'order management'],
      weight: 2
    }
  ];

  // ---------------------------------------------------------------------------
  // Context field patterns
  // ---------------------------------------------------------------------------
  const TIMELINE_PATTERNS = [
    /\b(deadline|due|deliver|complete|finish|launch|ready)\b.*?\b(\d+\s*(day|week|month|hour)s?|jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i,
    /\bby\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/i,
    /\bby\s+(\d{1,2}[\/\-.]\d{1,2}([\/\-.]\d{2,4})?)\b/i,
    /\bin\s+(\d+)\s+(days?|weeks?|months?)\b/i,
    /\bwithin\s+(\d+)\s+(days?|weeks?|months?)\b/i,
    /\b(asap|as soon as possible|urgently|immediately)\b/i,
    /\b(quickly|soon|fast)\b/i,
  ];

  const BUDGET_PATTERNS = [
    /\b(budget|cost|price|pay|payment|charge|fee)\b[^.]*?[\$£€₹¥₩]?\s*[\d,]+/i,
    /[\$£€₹¥₩]\s*[\d,]+(\.\d{2})?/,
    /\b[\d,]+\s*(dollars?|usd|gbp|eur|inr|rupees?|pounds?|euros?)\b/i,
    /\b(fixed price|hourly rate|per hour|per day|per project)\b/i,
  ];

  const AUDIENCE_PATTERNS = [
    /\b(target audience|users?|customers?|clients?|visitors?|audience|demographic|age group)\b/i,
    /\bfor\s+(kids?|children|adults?|seniors?|professionals?|students?|businesses?|startups?)\b/i,
  ];

  const PLATFORM_PATTERNS = [
    /\b(ios|android|windows|mac|linux|web|desktop|mobile|tablet|cross.?platform)\b/i,
    /\b(chrome|safari|firefox|browser)\b/i,
  ];

  // ---------------------------------------------------------------------------
  // Public API
  // ---------------------------------------------------------------------------

  /**
   * Detect the primary and secondary project domain from text.
   * Returns { primary, secondary, confidence, allMatches }
   */
  function detectDomain(text) {
    const lower = text.toLowerCase();
    const scores = [];

    for (const domain of DOMAINS) {
      let score = 0;
      const matchedKeywords = [];
      for (const kw of domain.keywords) {
        if (lower.includes(kw)) {
          score += domain.weight;
          matchedKeywords.push(kw);
        }
      }
      if (score > 0) scores.push({ domain, score, matchedKeywords });
    }

    scores.sort((a, b) => b.score - a.score);

    return {
      primary: scores[0] ? scores[0].domain : null,
      secondary: scores[1] ? scores[1].domain : null,
      confidence: scores[0] ? Math.min(scores[0].score / 4, 1) : 0,
      allMatches: scores
    };
  }

  /**
   * Extract structured context fields from the text.
   * Returns an object with present/absent flags and source excerpts.
   */
  function extractContext(text, segments) {
    const context = {
      hasTimeline: false,
      timelineSegments: [],
      timelineVague: false,

      hasBudget: false,
      budgetSegments: [],
      budgetVague: false,

      hasAudience: false,
      audienceSegments: [],

      hasPlatform: false,
      platformSegments: [],

      hasTechSpecs: false,
      techSpecSegments: [],
    };

    // Check each segment against patterns
    for (const seg of segments) {
      const t = seg.text;

      // Timeline
      for (const pat of TIMELINE_PATTERNS) {
        if (pat.test(t)) {
          context.hasTimeline = true;
          // Vague if no specific date/number
          if (/\b(quickly|soon|fast|asap|urgently|immediately)\b/i.test(t)) {
            context.timelineVague = true;
          }
          if (!context.timelineSegments.find(s => s.text === t)) {
            context.timelineSegments.push(seg);
          }
          break;
        }
      }

      // Budget
      for (const pat of BUDGET_PATTERNS) {
        if (pat.test(t)) {
          context.hasBudget = true;
          if (/\b(flexible|negotiable|discuss|tbd|to be confirmed)\b/i.test(t)) {
            context.budgetVague = true;
          }
          if (!context.budgetSegments.find(s => s.text === t)) {
            context.budgetSegments.push(seg);
          }
          break;
        }
      }

      // Audience
      for (const pat of AUDIENCE_PATTERNS) {
        if (pat.test(t)) {
          context.hasAudience = true;
          if (!context.audienceSegments.find(s => s.text === t)) {
            context.audienceSegments.push(seg);
          }
          break;
        }
      }

      // Platform
      for (const pat of PLATFORM_PATTERNS) {
        if (pat.test(t)) {
          context.hasPlatform = true;
          if (!context.platformSegments.find(s => s.text === t)) {
            context.platformSegments.push(seg);
          }
          break;
        }
      }
    }

    return context;
  }

  /**
   * Determine which missing-information fields are contextually relevant
   * for a given project domain.
   */
  function getRelevantMissingFields(domainId) {
    const fieldMap = {
      website: [
        { id: 'page_count', label: 'Number of Pages', reason: 'Knowing the number of pages helps estimate scope and effort.' },
        { id: 'content_responsibility', label: 'Content Responsibility', reason: 'Clarifying who supplies the text and images prevents scope creep.' },
        { id: 'hosting_domain', label: 'Hosting & Domain', reason: 'Knowing if the client has hosting affects deployment requirements.' },
        { id: 'brand_assets', label: 'Brand Assets', reason: 'Logos, colours, and fonts are needed before design can begin.' },
        { id: 'responsive', label: 'Responsive / Mobile Support', reason: 'Confirms whether mobile-friendly design is required.' },
      ],
      mobile_app: [
        { id: 'platform', label: 'Target Platform (iOS / Android / Both)', reason: 'The platform determines technology stack and effort.' },
        { id: 'auth', label: 'Authentication Method', reason: 'Login requirements affect architecture significantly.' },
        { id: 'backend', label: 'Backend / API Requirements', reason: 'Confirms whether a server or existing API is needed.' },
        { id: 'monetisation', label: 'Monetisation Model', reason: 'Subscription, free, or paid affects design and stores.' },
      ],
      logo_branding: [
        { id: 'brand_personality', label: 'Brand Personality / Values', reason: 'Understanding the brand voice guides creative direction.' },
        { id: 'colour_preference', label: 'Colour Preferences', reason: 'Preferred or restricted colours are essential for design.' },
        { id: 'file_formats', label: 'Required File Formats', reason: 'Delivery formats (AI, PDF, PNG, SVG) should be agreed upfront.' },
        { id: 'concepts', label: 'Number of Concepts', reason: 'Defines the scope of initial design exploration.' },
        { id: 'brand_guide', label: 'Brand Guidelines Document', reason: 'A brand guide is a separate deliverable; its inclusion must be confirmed.' },
      ],
      graphic_design: [
        { id: 'dimensions', label: 'Dimensions / Sizes', reason: 'Print and digital assets require specific dimensions.' },
        { id: 'variations', label: 'Number of Variations', reason: 'Defines the scope of deliverables.' },
        { id: 'brand_assets', label: 'Brand Assets', reason: 'Logos, colours, and fonts must be provided before design.' },
        { id: 'file_formats', label: 'Required File Formats', reason: 'Output formats affect software and production workflow.' },
      ],
      ui_ux: [
        { id: 'screens', label: 'Number of Screens / Views', reason: 'Scope depends on how many distinct screens need designing.' },
        { id: 'design_system', label: 'Existing Design System', reason: 'Determines whether to build from scratch or extend existing components.' },
        { id: 'prototype', label: 'Prototype Fidelity Required', reason: 'Wireframes vs. interactive prototypes differ in effort.' },
      ],
      video_editing: [
        { id: 'video_duration', label: 'Video Duration', reason: 'Video duration drives editing time and must be confirmed before work starts.' },
        { id: 'footage_format', label: 'Footage Format & Quality', reason: 'Source file format affects compatibility and workflow.' },
        { id: 'output_format', label: 'Output Format & Resolution', reason: 'Delivery specs (MP4, 1080p, etc.) must be confirmed.' },
        { id: 'music_rights', label: 'Music / Audio Rights', reason: 'Background music requires licensing or client-provided audio.' },
        { id: 'revisions', label: 'Number of Revisions', reason: 'Revision rounds define the scope of post-production.' },
      ],
      animation: [
        { id: 'duration', label: 'Animation Duration', reason: 'Total length drives effort and cost.' },
        { id: 'style', label: 'Animation Style', reason: '2D, 3D, motion graphics, or character animation have different workflows.' },
        { id: 'voiceover', label: 'Voiceover or Audio', reason: 'Confirms whether a voice track needs to be sourced.' },
      ],
      content_writing: [
        { id: 'word_count', label: 'Word Count per Piece', reason: 'Defines scope and pricing.' },
        { id: 'tone_voice', label: 'Tone of Voice', reason: 'Formal, casual, technical, or conversational style affects quality.' },
        { id: 'seo_keywords', label: 'SEO Keywords', reason: 'Required for search-optimised content.' },
        { id: 'references', label: 'Reference Sources', reason: 'Factual content requires agreed sources or client-supplied data.' },
      ],
      digital_marketing: [
        { id: 'target_audience', label: 'Target Audience', reason: 'Demographics and interests determine campaign strategy.' },
        { id: 'ad_budget', label: 'Advertising Budget', reason: 'Paid campaigns require a separate media spend budget.' },
        { id: 'kpis', label: 'KPIs / Success Metrics', reason: 'Defines what success looks like for the campaign.' },
        { id: 'channels', label: 'Marketing Channels', reason: 'Specifies which platforms the campaign will run on.' },
      ],
      social_media: [
        { id: 'platforms', label: 'Social Media Platforms', reason: 'Each platform has different content formats and requirements.' },
        { id: 'post_frequency', label: 'Posting Frequency', reason: 'Defines the volume and effort of the engagement.' },
        { id: 'content_creation', label: 'Content Creation vs Scheduling', reason: 'Clarifies whether creative production is included.' },
      ],
      data_analysis: [
        { id: 'dataset', label: 'Dataset Availability', reason: 'The analysis cannot begin without confirmed data access.' },
        { id: 'output_format', label: 'Desired Output Format', reason: 'Report, dashboard, or raw data export changes deliverables.' },
        { id: 'tools', label: 'Preferred Tools / Software', reason: 'Excel, Python, Tableau, or Power BI have different costs.' },
        { id: 'analysis_scope', label: 'Analysis Scope', reason: 'Defines the depth and breadth of the analytical work.' },
      ],
      software_dev: [
        { id: 'tech_stack', label: 'Preferred Technology Stack', reason: 'Technology choices affect compatibility and maintenance.' },
        { id: 'integrations', label: 'Third-Party Integrations', reason: 'APIs and services add complexity and cost.' },
        { id: 'security', label: 'Security Requirements', reason: 'Authentication, authorisation, and data protection must be scoped.' },
        { id: 'scalability', label: 'Scalability Requirements', reason: 'Expected user volume affects architecture decisions.' },
      ],
      presentation: [
        { id: 'slide_count', label: 'Number of Slides', reason: 'Defines the scope of the presentation.' },
        { id: 'brand_assets', label: 'Brand Assets', reason: 'Logos, colours, and fonts must be provided.' },
        { id: 'content', label: 'Content / Script', reason: 'Confirms whether the client provides text or needs copywriting.' },
      ],
      consulting: [
        { id: 'scope', label: 'Research / Consulting Scope', reason: 'Defines the boundaries and depth of the engagement.' },
        { id: 'deliverables', label: 'Expected Deliverables', reason: 'Report, presentation, recommendations, or strategy document?' },
        { id: 'data_access', label: 'Access to Data / Resources', reason: 'Confirms what information the consultant can access.' },
      ],
      ecommerce: [
        { id: 'product_count', label: 'Number of Products', reason: 'Product volume affects catalogue and import effort.' },
        { id: 'payment_gateway', label: 'Payment Gateway', reason: 'Preferred payment provider must be confirmed.' },
        { id: 'platform', label: 'E-Commerce Platform', reason: 'Shopify, WooCommerce, or custom affects development path.' },
        { id: 'shipping', label: 'Shipping / Delivery Rules', reason: 'Shipping configuration adds scope if complex.' },
      ],
    };

    // Universal fields relevant to nearly all projects
    const universal = [
      { id: 'timeline', label: 'Project Timeline / Deadline', reason: 'A confirmed deadline is essential for scheduling work.' },
      { id: 'budget', label: 'Project Budget', reason: 'Budget determines scope and prevents misaligned expectations.' },
      { id: 'revisions', label: 'Revision Policy', reason: 'Agreeing revision rounds protects both parties.' },
    ];

    const domainFields = fieldMap[domainId] || [
      { id: 'deliverables', label: 'Expected Deliverables', reason: 'Defines exactly what the client will receive.' },
      { id: 'scope', label: 'Project Scope', reason: 'Confirms the boundaries of the work.' },
    ];

    return { domainFields, universal };
  }

  return {
    detectDomain,
    extractContext,
    getRelevantMissingFields,
    DOMAINS
  };

})();
