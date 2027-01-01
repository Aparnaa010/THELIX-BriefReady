/**
 * analyzer.js
 * Orchestrates the full analysis pipeline.
 * Converts raw client text into structured findings.
 */

const Analyzer = (() => {

  // ---------------------------------------------------------------------------
  // Requirement extraction patterns
  // Each entry defines a recognisable requirement type with:
  //   - id: unique identifier
  //   - label: display name
  //   - patterns: regex patterns that trigger this requirement
  //   - keywords: words used for quotation matching
  //   - domains: project domain IDs where this applies (empty = universal)
  //   - extractDetail: optional fn(match, sentence) → detail string
  // ---------------------------------------------------------------------------

  const REQUIREMENT_PATTERNS = [

    // ── Pages / Structure ────────────────────────────────────────────────────
    {
      id: 'page_count',
      label: 'Number of Pages',
      patterns: [
        /\bone[\s-]page\b/i,
        /\b1[\s-]page\b/i,
        /\b(\d+)[\s-]*pages?\b/i,
        /\b(two|three|four|five|six|seven|eight|nine|ten)[\s-]page\b/i,
        /\b(two|three|four|five|six|seven|eight|nine|ten)\s+pages?\b/i,
      ],
      keywords: ['page', 'pages'],
      domains: ['website', 'ecommerce', 'ui_ux', 'presentation'],
      extractDetail: (m, s) => {
        const match = s.match(/(one|two|three|four|five|six|seven|eight|nine|ten|\d+)[\s-]*pages?/i);
        if (match) return match[0];
        return null;
      }
    },

    // ── Contact Form ─────────────────────────────────────────────────────────
    {
      id: 'contact_form',
      label: 'Contact Form',
      patterns: [/\bcontact\s+form\b/i],
      keywords: ['contact form'],
      domains: ['website', 'ecommerce', 'ui_ux'],
    },

    // ── Gallery ──────────────────────────────────────────────────────────────
    {
      id: 'gallery',
      label: 'Image Gallery',
      patterns: [/\bgallery\b/i, /\bimage\s+gallery\b/i, /\bphoto\s+gallery\b/i],
      keywords: ['gallery'],
      domains: ['website', 'ui_ux', 'graphic_design'],
    },

    // ── Blog ─────────────────────────────────────────────────────────────────
    {
      id: 'blog',
      label: 'Blog',
      patterns: [/\bblog\b/i],
      keywords: ['blog'],
      domains: ['website', 'ecommerce'],
    },

    // ── Online Booking ────────────────────────────────────────────────────────
    {
      id: 'online_booking',
      label: 'Online Booking',
      patterns: [/\bonline\s+booking\b/i, /\bappointment\s+booking\b/i, /\bbooking\s+system\b/i, /\breservation\s+system\b/i],
      keywords: ['online booking', 'booking', 'appointment'],
      domains: ['website', 'mobile_app'],
    },

    // ── Payment / Payment Gateway ─────────────────────────────────────────────
    {
      id: 'payment',
      label: 'Payment Integration',
      patterns: [
        /\bpayment\s+(?:integration|gateway|processing|system)\b/i,
        /\bpayment\s+gateway\b/i,
        /\bonline\s+payment[s]?\b/i,
        /\bpay(?:pal|stack|fast|u)?\b/i,
        /\bstripe\b/i,
        /\bcheckout\b/i,
        /\bpayment\b/i,
      ],
      keywords: ['payment', 'checkout', 'payment gateway', 'online payments'],
      domains: ['website', 'mobile_app', 'ecommerce'],
    },

    // ── User Registration / Auth ──────────────────────────────────────────────
    {
      id: 'user_registration',
      label: 'User Registration & Login',
      patterns: [/\buser\s+registration\b/i, /\bsign[\s-]?up\b/i, /\bsign[\s-]?in\b/i, /\blog[\s-]?in\b/i, /\buser\s+account[s]?\b/i, /\bauthentication\b/i, /\bregister\b/i],
      keywords: ['registration', 'login', 'sign up', 'sign in', 'user account'],
      domains: ['website', 'mobile_app', 'software_dev'],
    },

    // ── Restaurant Listings ───────────────────────────────────────────────────
    {
      id: 'restaurant_listings',
      label: 'Restaurant Listings',
      patterns: [/\brestaurant\s+listing[s]?\b/i, /\brestaurant\s+directory\b/i],
      keywords: ['restaurant listings', 'restaurant'],
      domains: ['mobile_app', 'website'],
    },

    // ── Shopping Cart ─────────────────────────────────────────────────────────
    {
      id: 'shopping_cart',
      label: 'Shopping Cart',
      patterns: [/\b(?:shopping\s+)?cart\b/i, /\bbasket\b/i],
      keywords: ['cart', 'basket', 'shopping cart'],
      domains: ['website', 'mobile_app', 'ecommerce'],
    },

    // ── Logo Design ───────────────────────────────────────────────────────────
    {
      id: 'logo_design',
      label: 'Logo Design',
      patterns: [/\bdesign\s+a\s+logo\b/i, /\blogo\s+design\b/i, /\bnew\s+logo\b/i, /\bcreate\s+a\s+logo\b/i, /\blogo\b/i],
      keywords: ['logo'],
      domains: ['logo_branding', 'graphic_design'],
    },

    // ── Design Concepts ───────────────────────────────────────────────────────
    {
      id: 'design_concepts',
      label: 'Design Concepts',
      patterns: [/\b(\d+|two|three|four|five|six)\s+concepts?\b/i, /\b(\d+|two|three|four|five|six)\s+(?:design\s+)?options?\b/i, /\b(\d+|two|three|four|five|six)\s+variations?\b/i],
      keywords: ['concepts', 'options', 'variations'],
      domains: ['logo_branding', 'graphic_design', 'ui_ux'],
      extractDetail: (m, s) => {
        const match = s.match(/(\d+|two|three|four|five|six)\s+(?:design\s+)?(?:concept|option|variation)/i);
        return match ? match[0] : null;
      }
    },

    // ── File Formats ──────────────────────────────────────────────────────────
    {
      id: 'file_formats',
      label: 'File Format Deliverables',
      patterns: [/\b(png|svg|pdf|ai|eps|jpg|jpeg|psd|gif|webp|mp4|mov|avi|wav|mp3)\b/i],
      keywords: ['png', 'svg', 'pdf', 'ai', 'eps', 'jpg', 'format', 'file'],
      domains: ['logo_branding', 'graphic_design', 'video_editing', 'animation'],
      extractDetail: (m, s) => {
        const formats = s.match(/\b(png|svg|pdf|ai|eps|jpg|jpeg|psd|gif|webp|mp4|mov|avi|wav|mp3)\b/gi);
        return formats ? formats.join(', ').toUpperCase() : null;
      }
    },

    // ── Brand Guide ───────────────────────────────────────────────────────────
    {
      id: 'brand_guide',
      label: 'Brand Guidelines',
      patterns: [/\bbrand\s+(?:guide|guidelines|manual|book|identity|kit)\b/i, /\bstyle\s+guide\b/i],
      keywords: ['brand guide', 'brand guidelines', 'style guide'],
      domains: ['logo_branding', 'graphic_design'],
    },

    // ── Video Count / Videos ──────────────────────────────────────────────────
    {
      id: 'video_count',
      label: 'Number of Videos',
      patterns: [/\b(\d+)\s+(?:short\s+)?(?:promotional\s+)?videos?\b/i, /\b(\d+)\s+clips?\b/i],
      keywords: ['video', 'videos', 'clips'],
      domains: ['video_editing', 'animation'],
      extractDetail: (m, s) => {
        const match = s.match(/(\d+)\s+(?:short\s+)?(?:promotional\s+)?videos?/i);
        return match ? match[0] : null;
      }
    },

    // ── Video Duration ─────────────────────────────────────────────────────────
    {
      id: 'video_duration',
      label: 'Video Duration',
      patterns: [/\b(\d+)\s*(?:to\s*\d+)?\s*seconds?\b/i, /\b(\d+)\s*(?:to\s*\d+)?\s*minutes?\b/i, /\baround\s+\d+\s+seconds?\b/i],
      keywords: ['seconds', 'minutes', 'duration'],
      domains: ['video_editing', 'animation'],
      extractDetail: (m, s) => {
        const match = s.match(/(\d+)\s*(?:to\s*\d+)?\s*(?:second|minute)s?/i);
        return match ? match[0] : null;
      }
    },

    // ── Subtitles ─────────────────────────────────────────────────────────────
    {
      id: 'subtitles',
      label: 'Subtitles / Captions',
      patterns: [/\bsubtitles?\b/i, /\bcaptions?\b/i],
      keywords: ['subtitles', 'captions'],
      domains: ['video_editing', 'animation'],
    },

    // ── Background Music ──────────────────────────────────────────────────────
    {
      id: 'background_music',
      label: 'Background Music',
      patterns: [/\bbackground\s+music\b/i, /\bmusic\b/i, /\baudio\s+track\b/i, /\bsoundtrack\b/i],
      keywords: ['music', 'background music', 'audio'],
      domains: ['video_editing', 'animation'],
    },

    // ── Source Footage ─────────────────────────────────────────────────────────
    {
      id: 'source_footage',
      label: 'Source Footage Provided',
      patterns: [/\bfootage\s+(?:i|we|client)\s+will\s+provide\b/i, /\bfrom\s+the\s+footage\b/i, /\bprovide\s+(?:the\s+)?footage\b/i, /\bi\s+will\s+(?:send|provide)\b/i, /\bsource\s+footage\b/i],
      keywords: ['footage', 'provide', 'client will provide'],
      domains: ['video_editing'],
    },

    // ── Deadline (specific) ───────────────────────────────────────────────────
    {
      id: 'deadline',
      label: 'Project Deadline',
      patterns: [
        /\bby\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2}\b/i,
        /\bby\s+\d{1,2}[\/\-.]\d{1,2}([\/\-.]\d{2,4})?\b/i,
        /\bdeadline\s+is\b/i,
        /\bdeliver\s+by\b/i,
        /\bdue\s+(on|by)\b/i,
        /\bin\s+(\d+)\s+(days?|weeks?|months?)\b/i,
        /\bwithin\s+(\d+)\s+(days?|weeks?|months?)\b/i,
      ],
      keywords: ['deadline', 'deliver by', 'due', 'by february', 'by march', 'by april', 'by may', 'by june', 'by july', 'by august', 'by september', 'by october', 'by november', 'by december'],
      domains: [],
    },

    // ── Budget (specific) ─────────────────────────────────────────────────────
    {
      id: 'budget',
      label: 'Project Budget',
      patterns: [
        /[\$£€₹¥₩]\s*[\d,]+/,
        /\b[\d,]+\s*(dollars?|usd|gbp|eur|inr|rupees?|pounds?|euros?)\b/i,
        /\bbudget\s+is\b/i,
        /\bbudget\s+of\b/i,
      ],
      keywords: ['budget', 'rupees', 'dollars', 'pounds', 'euros'],
      domains: [],
      extractDetail: (m, s) => {
        const match = s.match(/([\$£€₹¥₩]\s*[\d,]+(\.\d{2})?|[\d,]+\s*(dollars?|usd|gbp|eur|inr|rupees?|pounds?|euros?))/i);
        return match ? match[0] : null;
      }
    },

    // ── Design Style ──────────────────────────────────────────────────────────
    {
      id: 'design_style',
      label: 'Design Style',
      patterns: [
        /\b(modern|clean|professional|minimal(?:ist)?|elegant|premium|luxury|luxurious|bold|creative|classic|vintage|flat|material|neumorphic)\s+design\b/i,
        /\bdesign\s+should\s+be\s+(modern|clean|professional|minimal|elegant|premium|luxury|luxurious|bold|creative|classic|vintage|flat|simple)\b/i,
        /\blook\s+(modern|clean|professional|minimal|elegant|premium|luxurious|bold|creative|classic|vintage|simple|attractive|nice)\b/i,
        /\b(modern|clean|professional|minimal(?:ist)?|elegant|premium|luxury|luxurious)\s+(?:look|feel|aesthetic|style|theme|vibe)\b/i,
        /\bkeep\s+it\s+(clean|professional|simple|minimal|elegant|modern)\b/i,
        /\bshould\s+(?:look|be)\s+(modern|clean|professional|simple|minimal|elegant|premium|attractive)\b/i,
        /\bsomething\s+(minimal|clean|professional|modern|simple|elegant)\b/i,
        /\b(clean|professional)\s+and\s+(professional|clean|minimal|modern|simple)\b/i,
      ],
      keywords: ['design', 'modern', 'minimal', 'elegant', 'premium', 'simple', 'clean', 'professional'],
      domains: ['website', 'mobile_app', 'logo_branding', 'graphic_design', 'ui_ux', 'presentation'],
    },

    // ── Responsive Design ─────────────────────────────────────────────────────
    {
      id: 'responsive_design',
      label: 'Responsive Design',
      patterns: [/\bresponsive\b/i, /\bmobile[\s-]?friendly\b/i, /\bworks?\s+on\s+mobile\b/i, /\bmobile\s+compatible\b/i],
      keywords: ['responsive', 'mobile friendly'],
      domains: ['website', 'ecommerce', 'ui_ux'],
    },

    // ── E-Commerce / Online Store ─────────────────────────────────────────────
    {
      id: 'ecommerce_store',
      label: 'E-Commerce / Online Store',
      patterns: [/\bonline\s+store\b/i, /\be[\s-]?commerce\b/i, /\bshop(?:ping)?\s+(?:store|site|section)\b/i, /\bsell\s+(?:products?|items?|online)\b/i],
      keywords: ['online store', 'ecommerce', 'shop'],
      domains: ['website', 'ecommerce', 'mobile_app'],
    },

    // ── SEO ───────────────────────────────────────────────────────────────────
    {
      id: 'seo',
      label: 'SEO Optimisation',
      patterns: [/\bseo\b/i, /\bsearch\s+engine\s+optimis/i, /\bsearch\s+rankings?\b/i],
      keywords: ['seo', 'search engine'],
      domains: ['website', 'ecommerce', 'content_writing'],
    },

    // ── CMS ───────────────────────────────────────────────────────────────────
    {
      id: 'cms',
      label: 'Content Management System',
      patterns: [/\bcms\b/i, /\bcontent\s+management\b/i, /\bwordpress\b/i, /\bwix\b/i, /\bsquarespace\b/i, /\bwebflow\b/i],
      keywords: ['cms', 'wordpress', 'content management'],
      domains: ['website', 'ecommerce'],
    },

    // ── Push Notifications ────────────────────────────────────────────────────
    {
      id: 'push_notifications',
      label: 'Push Notifications',
      patterns: [/\bpush\s+notification[s]?\b/i, /\bnotification[s]?\b/i],
      keywords: ['push notifications', 'notifications'],
      domains: ['mobile_app'],
    },

    // ── Social Media Integration ──────────────────────────────────────────────
    {
      id: 'social_media_integration',
      label: 'Social Media Integration',
      patterns: [/\bsocial\s+media\s+(?:links?|integration|sharing|feed)\b/i, /\bshare\s+on\s+social\b/i, /\binstagram\s+feed\b/i],
      keywords: ['social media', 'social links', 'instagram'],
      domains: ['website', 'mobile_app'],
    },

    // ── Multilingual ──────────────────────────────────────────────────────────
    {
      id: 'multilingual',
      label: 'Multilingual Support',
      patterns: [/\bmulti(?:lingual|language)\b/i, /\b(?:multiple|several)\s+languages?\b/i, /\btranslation[s]?\b/i],
      keywords: ['multilingual', 'multiple languages', 'translation'],
      domains: ['website', 'mobile_app'],
    },

    // ── Analytics ─────────────────────────────────────────────────────────────
    {
      id: 'analytics',
      label: 'Analytics / Tracking',
      patterns: [/\banalytics\b/i, /\bgoogle\s+analytics\b/i, /\btracking\b/i],
      keywords: ['analytics', 'tracking', 'google analytics'],
      domains: ['website', 'mobile_app', 'digital_marketing'],
    },

    // ── Content Writing ───────────────────────────────────────────────────────
    {
      id: 'content_writing',
      label: 'Content Writing',
      patterns: [/\bwrite\s+(?:the\s+)?content\b/i, /\bcontent\s+writing\b/i, /\bcopywriting\b/i, /\bwrite\s+(?:the\s+)?copy\b/i],
      keywords: ['content writing', 'copywriting', 'write content'],
      domains: ['content_writing', 'website'],
    },

    // ── Data Visualisation ────────────────────────────────────────────────────
    {
      id: 'data_visualisation',
      label: 'Data Visualisation',
      patterns: [/\bdata\s+visuali[sz]ation\b/i, /\bcharts?\b/i, /\bgraphs?\b/i, /\bdashboard\b/i],
      keywords: ['visualisation', 'charts', 'graphs', 'dashboard'],
      domains: ['data_analysis'],
    },

    // ── Presentation Slides ───────────────────────────────────────────────────
    {
      id: 'slide_deck',
      label: 'Slide Deck',
      patterns: [/\bslide\s+deck\b/i, /\bpresentation\b/i, /\bpowerpoint\b/i, /\bpitch\s+deck\b/i, /\bkeynote\b/i],
      keywords: ['presentation', 'slides', 'slide deck', 'pitch deck'],
      domains: ['presentation'],
    },

    // ── Food Delivery ─────────────────────────────────────────────────────────
    {
      id: 'food_delivery',
      label: 'Food Delivery Application',
      patterns: [/\bfood\s+delivery\b/i, /\bfood\s+ordering\b/i],
      keywords: ['food delivery', 'food ordering'],
      domains: ['mobile_app', 'website'],
    },

    // ── Portfolio Website ─────────────────────────────────────────────────────
    {
      id: 'portfolio_website',
      label: 'Portfolio Website',
      patterns: [/\bportfolio\s+(?:website|site|page)\b/i, /\bportfolio\b/i],
      keywords: ['portfolio'],
      domains: ['website'],
    },

    // ── Business Website ──────────────────────────────────────────────────────
    {
      id: 'business_website',
      label: 'Business Website',
      patterns: [/\bbusiness\s+(?:website|site)\b/i, /\bcompany\s+(?:website|site)\b/i, /\bcorporate\s+(?:website|site)\b/i],
      keywords: ['business website', 'company website'],
      domains: ['website'],
    },

    // ── Bakery / Restaurant Website ───────────────────────────────────────────
    {
      id: 'industry_website',
      label: 'Industry-Specific Website',
      patterns: [/\b(bakery|restaurant|cafe|salon|spa|gym|hotel|school|hospital|clinic|store|shop)\s+(?:website|site|page)?\b/i],
      keywords: ['bakery', 'restaurant', 'cafe'],
      domains: ['website'],
      extractDetail: (m, s) => {
        const match = s.match(/(bakery|restaurant|cafe|salon|spa|gym|hotel|school|hospital|clinic|store|shop)/i);
        return match ? `${match[0].charAt(0).toUpperCase() + match[0].slice(1)} website` : null;
      }
    },

    // ── Revisions ─────────────────────────────────────────────────────────────
    {
      id: 'revisions',
      label: 'Revision Rounds',
      patterns: [/\b(\d+|unlimited)\s+revisions?\b/i, /\brevision\s+(?:rounds?|cycles?)\b/i, /\bamendments?\b/i],
      keywords: ['revision', 'revisions', 'amendments'],
      domains: [],
    },

    // ── Maintenance ───────────────────────────────────────────────────────────
    {
      id: 'maintenance',
      label: 'Ongoing Maintenance',
      patterns: [/\bmaintenance\b/i, /\bongoing\s+support\b/i, /\bafter[\s-]?care\b/i, /\bpost[\s-]?launch\s+support\b/i],
      keywords: ['maintenance', 'support', 'ongoing'],
      domains: ['website', 'mobile_app', 'software_dev'],
    },

    // ── Training / Handover ───────────────────────────────────────────────────
    {
      id: 'training',
      label: 'Training / Handover',
      patterns: [/\btraining\b/i, /\bhandover\b/i, /\bonboarding\b/i, /\bwalkthrough\b/i],
      keywords: ['training', 'handover', 'walkthrough'],
      domains: ['website', 'software_dev'],
    },

    // ── Colour Scheme ─────────────────────────────────────────────────────────
    {
      id: 'colour_scheme',
      label: 'Colour Scheme',
      patterns: [/\bcolou?r\s+scheme\b/i, /\bcolou?r\s+palette\b/i, /\bspecific\s+colou?rs?\b/i, /\buse\s+(?:the\s+)?colou?rs?\b/i],
      keywords: ['colour scheme', 'color scheme', 'palette'],
      domains: ['website', 'logo_branding', 'graphic_design', 'ui_ux'],
    },

    // ── Testimonials / Reviews ────────────────────────────────────────────────
    {
      id: 'testimonials',
      label: 'Testimonials / Reviews Section',
      patterns: [/\btestimonials?\b/i, /\breviews?\s+section\b/i, /\bclient\s+reviews?\b/i],
      keywords: ['testimonials', 'reviews'],
      domains: ['website'],
    },

    // ── Newsletter / Email Integration ────────────────────────────────────────
    {
      id: 'newsletter',
      label: 'Newsletter / Email Integration',
      patterns: [/\bnewsletter\b/i, /\bemail\s+(?:signup|sign[\s-]?up|subscription|list)\b/i, /\bmailchimp\b/i],
      keywords: ['newsletter', 'email signup', 'mailchimp'],
      domains: ['website', 'digital_marketing'],
    },

  ];

  // ---------------------------------------------------------------------------
  // Pipeline
  // ---------------------------------------------------------------------------

  /**
   * Run the full analysis pipeline on raw client text.
   * Returns a structured AnalysisResult object.
   */
  function analyse(rawText) {
    if (!rawText || rawText.trim().length === 0) {
      return createEmptyResult('empty_input');
    }

    const trimmed = rawText.trim();

    // Detect very short or vague input
    if (trimmed.length < 20) {
      return createEmptyResult('too_short');
    }

    // Step 1: Process text
    const segments = TextProcessor.splitIntoSegments(trimmed);

    // Step 2: Detect domain
    const domainResult = ContextDetector.detectDomain(trimmed);
    const context = ContextDetector.extractContext(trimmed, segments);

    // Step 3: Extract requirements
    const rawFindings = extractRequirements(segments, trimmed, domainResult);

    // Step 4: Detect contradictions
    const contradictions = Classifier.detectContradictions(rawFindings);

    // Merge contradictions into findings (they replace or annotate originals)
    const allRawFindings = [...rawFindings, ...contradictions];

    // Step 5: Classify
    const classified = classifyFindings(allRawFindings);

    // Step 6: Detect missing information
    const missingItems = MissingDetector.detectMissing(
      domainResult.primary ? domainResult.primary.id : null,
      classified.confirmed,
      classified.unclear,
      context,
      trimmed
    );

    // Step 7: Check for vague/insufficient input
    const isVagueInput = checkVagueInput(trimmed, classified, domainResult);

    // Step 8: Generate brief
    const brief = BriefGenerator.generate({
      rawText: trimmed,
      domain: domainResult,
      context,
      confirmed: classified.confirmed,
      unclear: classified.unclear,
      excluded: classified.excluded,
      missing: missingItems
    });

    return {
      status: 'success',
      isVagueInput,
      rawText: trimmed,
      domain: domainResult,
      context,
      findings: {
        confirmed: classified.confirmed,
        unclear: classified.unclear,
        excluded: classified.excluded,
        missing: missingItems
      },
      summary: {
        confirmedCount: classified.confirmed.length,
        unclearCount: classified.unclear.length,
        missingCount: missingItems.length,
        excludedCount: classified.excluded.length
      },
      brief
    };
  }

  /**
   * Extract requirements from segments using pattern matching.
   */
  function extractRequirements(segments, rawText, domainResult) {
    const findings = [];
    const foundIds = new Set();
    const primaryDomainId = domainResult.primary ? domainResult.primary.id : null;

    for (const seg of segments) {
      const segText = seg.text;

      for (const reqPattern of REQUIREMENT_PATTERNS) {
        // Domain filtering: only apply pattern if domain matches or pattern is universal
        if (reqPattern.domains.length > 0 && primaryDomainId) {
          const relevantDomains = [
            ...(domainResult.allMatches || []).map(m => m.domain.id)
          ];
          const hasRelevantDomain = reqPattern.domains.some(d => relevantDomains.includes(d));
          // Still process universal patterns and patterns for any detected domain
          if (!hasRelevantDomain && reqPattern.domains.length > 0) {
            // Check if any domain matched at all (even low score)
            const allDomainIds = (domainResult.allMatches || []).map(m => m.domain.id);
            if (!reqPattern.domains.some(d => allDomainIds.includes(d))) {
              // Skip only if we have a domain and this pattern doesn't apply
              if (primaryDomainId && !reqPattern.domains.includes(primaryDomainId)) {
                continue;
              }
            }
          }
        }

        let matched = false;
        for (const pat of reqPattern.patterns) {
          if (pat.test(segText)) {
            matched = true;
            break;
          }
        }

        if (!matched) continue;

        // Avoid duplicates
        const findingKey = `${reqPattern.id}::${segText.substring(0, 30)}`;
        if (foundIds.has(findingKey)) continue;
        foundIds.add(findingKey);

        // Find quotations
        const quotations = QuotationMatcher.findExactQuotations(
          reqPattern.keywords,
          [seg],
          rawText
        );

        let detail = null;
        if (reqPattern.extractDetail) {
          detail = reqPattern.extractDetail(null, segText);
        }

        findings.push({
          id: reqPattern.id,
          label: reqPattern.label,
          keywords: reqPattern.keywords || [],
          detail,
          text: segText,
          sourceSentence: segText,
          quotations,
          classification: null // will be set in classifyFindings
        });
      }

      // Also try to extract the general project type from the text
      extractProjectTypeFromSegment(seg, rawText, domainResult, findings, foundIds);
    }

    // De-duplicate findings by id (keep the first match)
    const deduped = [];
    const seenIds = new Set();
    for (const f of findings) {
      if (!seenIds.has(f.id)) {
        seenIds.add(f.id);
        deduped.push(f);
      } else {
        // Merge quotations if same id appears again
        const existing = deduped.find(d => d.id === f.id);
        if (existing) {
          for (const q of f.quotations) {
            if (!existing.quotations.includes(q)) {
              existing.quotations.push(q);
            }
          }
        }
      }
    }

    return deduped;
  }

  /**
   * Extract general project type as a finding.
   */
  function extractProjectTypeFromSegment(seg, rawText, domainResult, findings, foundIds) {
    const key = `project_type::${seg.text.substring(0, 20)}`;
    if (foundIds.has(key)) return;

    // Only create one project type finding
    if (findings.some(f => f.id === 'project_type')) return;

    const primary = domainResult.primary;
    if (!primary) return;

    // Find the segment that triggered the domain detection
    const lowerSeg = seg.text.toLowerCase();
    const hasMatchingKeyword = primary.keywords.some(kw => lowerSeg.includes(kw));
    if (!hasMatchingKeyword) return;

    foundIds.add(key);
    findings.push({
      id: 'project_type',
      label: 'Project Type',
      detail: primary.label,
      text: seg.text,
      sourceSentence: seg.text,
      quotations: [seg.text],
      classification: null
    });
  }

  /**
   * Classify all findings into confirmed / unclear / excluded.
   *
   * Key rule: uncertainty in a sentence applies to features that
   * appear AFTER the uncertainty marker, not to features mentioned
   * clearly before it. We track per-finding clause position.
   */
  function classifyFindings(findings) {
    const confirmed = [];
    const unclear = [];
    const excluded = [];

    for (const finding of findings) {
      // Contradictions are already classified as unclear
      if (finding.type === 'contradiction') {
        unclear.push({ ...finding, classification: 'unclear' });
        continue;
      }

      // Determine classification with sentence-scoped uncertainty
      const cls = finding.classification || classifyFinding(finding);

      const classified = { ...finding, classification: cls };

      if (cls === 'excluded') {
        // Extract a cleaner label for exclusions
        // Only update label if the extracted subject specifically matches this finding's keywords
        const extractedSubject = extractExclusionSubjectForFinding(finding);
        classified.label = extractedSubject || finding.label;
        classified.explanation = `The client explicitly states this should not be included.`;
        excluded.push(classified);
      } else if (cls === 'unclear') {
        classified.explanation = buildUnclearExplanation(finding);
        unclear.push(classified);
      } else {
        classified.explanation = buildConfirmedExplanation(finding);
        confirmed.push(classified);
      }
    }

    return { confirmed, unclear, excluded };
  }

  /**
   * Classify a single finding by examining both the finding's own keywords
   * and the source sentence structure.
   *
   * Rules (in priority order):
   * 1. If the feature keyword appears in a negation clause → excluded
   * 2. If the feature keyword appears AFTER an uncertainty marker
   *    in the same sentence → unclear
   * 3. If the feature is a vague quality descriptor → unclear
   * 4. If the feature is a vague deadline expression → unclear
   * 5. Otherwise → confirmed
   */
  function classifyFinding(finding) {
    const sentence = finding.sourceSentence || finding.text;

    // --- Priority 1: Negation check ---
    // Check if negation applies specifically to this feature's keywords
    if (isFeatureNegated(finding, sentence)) return 'excluded';

    // --- Priority 2: Is the feature after an uncertainty marker? ---
    if (isFeatureUncertain(finding, sentence)) return 'unclear';

    // --- Priority 3: Vague quality descriptors ---
    // Only flag design_style type findings as unclear
    if (finding.id === 'design_style' && Classifier.hasVagueDescriptors(sentence).found) {
      return 'unclear';
    }

    // --- Priority 4: Vague timeline ---
    if (finding.id === 'deadline' && Classifier.hasVagueTimeline(sentence)) {
      return 'unclear';
    }

    // --- Default: confirmed ---
    return 'confirmed';
  }

  /**
   * Determine if a feature is specifically negated in the sentence.
   * Checks if negation markers appear near the feature's keywords.
   */
  function isFeatureNegated(finding, sentence) {
    const lower = sentence.toLowerCase();
    const keywords = finding.keywords || [finding.label.toLowerCase()];

    // First check: is there any negation at all in the sentence?
    if (!Classifier.isNegation(sentence)) return false;

    // Second check: is the negation specifically about this feature?
    // We check that a negation word appears within ~40 chars before any keyword
    for (const kw of keywords) {
      const kwIndex = lower.indexOf(kw.toLowerCase());
      if (kwIndex === -1) continue;

      // Look for negation within a 60-char window before the keyword
      const windowStart = Math.max(0, kwIndex - 60);
      const window = lower.substring(windowStart, kwIndex + kw.length + 20);

      if (/\b(don'?t|do\s+not|not|no|without|exclude[sd]?|remove[sd]?|avoid[s]?|shouldn'?t|should\s+not|mustn'?t|must\s+not|won'?t\s+need|not\s+required|not\s+needed)\b/.test(window)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Determine if a feature is uncertain in the given sentence.
   * Checks if uncertainty markers appear before the feature's keywords.
   */
  function isFeatureUncertain(finding, sentence) {
    const lower = sentence.toLowerCase();
    const keywords = finding.keywords || [finding.label.toLowerCase()];

    // Check each keyword position
    for (const kw of keywords) {
      const kwIndex = lower.indexOf(kw.toLowerCase());
      if (kwIndex === -1) continue;

      // Look for uncertainty marker within 60 chars BEFORE the keyword
      const windowBefore = lower.substring(Math.max(0, kwIndex - 60), kwIndex);

      // Strong uncertainty: maybe, perhaps, might, could, possibly, later
      if (/\b(maybe|perhaps|possibly|might|could|probably|not\s+sure|unsure|optional|later|in\s+the\s+future|tbd|to\s+be\s+(decided|confirmed)|we\s+(might|may|could)|i\s+(might|may|could))\b/.test(windowBefore)) {
        return true;
      }

      // Conditional: "if", "depending on"
      if (/\b(if\s+(?:possible|needed|required|budget|time)|depending\s+on)\b/.test(windowBefore)) {
        return true;
      }

      // The uncertainty marker could appear at the sentence start (covers this keyword too)
      const sentenceLower = lower.trim();
      if (/^(maybe|perhaps|possibly|probably|not\s+sure)\b/.test(sentenceLower)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Build a human-readable explanation for a confirmed finding.
   */
  function buildConfirmedExplanation(finding) {
    if (finding.detail) {
      return `The client explicitly states: ${finding.detail}.`;
    }
    const label = finding.label.toLowerCase();
    return `The client explicitly requests ${label}.`;
  }

  /**
   * Build a human-readable explanation for an unclear finding.
   */
  function buildUnclearExplanation(finding) {
    const text = finding.text.toLowerCase();

    if (Classifier.isNegation(finding.text)) {
      return `The client mentions "${finding.label.toLowerCase()}" in a negative context. The exact scope of exclusion needs confirmation.`;
    }
    if (/\bmaybe\b|\bperhaps\b|\bpossibly\b/i.test(text)) {
      return `The client is uncertain about this requirement ("maybe", "perhaps"). It needs to be confirmed as in-scope before work begins.`;
    }
    if (/\blater\b|\bin the future\b/i.test(text)) {
      return `The client mentions this as a possible future requirement. It should be scoped for a later phase.`;
    }
    if (/\bmight\b|\bcould\b|\bmay\b/i.test(text)) {
      return `The client is not committed to this requirement. It should be confirmed before it is included in the scope.`;
    }
    if (Classifier.hasVagueDescriptors(finding.text).found) {
      const desc = Classifier.hasVagueDescriptors(finding.text).descriptor;
      return `The client describes the design as "${desc}", which is subjective. Specific design references or examples are needed to guide the work.`;
    }
    if (finding.type === 'contradiction') {
      return finding.explanation;
    }
    return `This requirement is not described in sufficient detail to implement directly. Further clarification is needed.`;
  }

  /**
   * Build a cleaner label for an excluded item.
   */
  function cleanExclusionLabel(text, fallback) {
    const subject = Classifier.extractExcludedSubject(text);
    if (subject && subject.length < 80) return subject;
    return fallback;
  }

  /**
   * Extract a contextually appropriate exclusion subject for a specific finding.
   * Unlike cleanExclusionLabel, this preserves the finding's label if the
   * extracted subject doesn't match this finding's concept.
   */
  function extractExclusionSubjectForFinding(finding) {
    const text = finding.text;
    const keywords = finding.keywords || [];
    const lower = text.toLowerCase();

    // Try to find a subject near each keyword
    for (const kw of keywords) {
      const kwIdx = lower.indexOf(kw.toLowerCase());
      if (kwIdx === -1) continue;

      // Extract a small window around the keyword
      const start = Math.max(0, kwIdx - 5);
      const end = Math.min(text.length, kwIdx + kw.length + 20);
      let subject = text.substring(kwIdx, end)
        .replace(/[.,;].*$/, '')
        .trim();

      if (subject.length > 2 && subject.length < 60) {
        return subject.charAt(0).toUpperCase() + subject.slice(1);
      }
    }

    // Fall back to finding's own label
    return finding.label;
  }

  /**
   * Determine if the overall input is too vague to analyse reliably.
   */
  function checkVagueInput(text, classified, domainResult) {
    const wordCount = text.split(/\s+/).length;
    const totalFindings = classified.confirmed.length + classified.unclear.length + classified.excluded.length;

    // Very short
    if (wordCount < 10) return true;

    // No domain detected and very few findings
    if (!domainResult.primary && totalFindings < 2) return true;

    // Only vague quality descriptors and nothing concrete
    const hasOnlyVague = classified.confirmed.length === 0 &&
                         classified.unclear.length > 0 &&
                         classified.unclear.every(f => Classifier.hasVagueDescriptors(f.text).found);

    return hasOnlyVague;
  }

  /**
   * Create an empty/error result.
   */
  function createEmptyResult(reason) {
    return {
      status: reason,
      rawText: '',
      domain: { primary: null, secondary: null, confidence: 0, allMatches: [] },
      context: {},
      findings: { confirmed: [], unclear: [], excluded: [], missing: [] },
      summary: { confirmedCount: 0, unclearCount: 0, missingCount: 0, excludedCount: 0 },
      brief: ''
    };
  }

  return { analyse };

})();
