/**
 * answerProcessor.js
 * Processes free-text answers from the freelancer using deterministic rules.
 *
 * Returns a ProcessedAnswer object:
 * {
 *   status:       'clear' | 'incomplete' | 'ambiguous' | 'contradictory' | 'excluded' | 'skipped'
 *   value:        string | null   — the extracted value when status is 'clear'
 *   issue:        string | null   — description of the problem when not clear
 *   followUpText: string | null   — a follow-up question when needed
 *   briefEntry:   object | null   — { label, value, source: 'clarification' }
 * }
 */

const AnswerProcessor = (() => {

  // ---------------------------------------------------------------------------
  // Pattern libraries
  // ---------------------------------------------------------------------------

  // Vague / non-specific answer patterns
  const VAGUE_PATTERNS = [
    /^(yes|no|ok|okay|sure|fine|maybe|perhaps|possibly|tbd|n\/a|not sure|unsure|don'?t know|not decided|to be confirmed|later|soon|normal|standard|usual|regular|typical|basic|simple|something like that|kind of|sort of|it depends|depends|varies|various|some)$/i,
    /\b(normal|standard|usual|typical|regular|basic)\s+(payment|option|feature|design|format|type|kind|thing)\b/i,
    /\b(something|anything)\s+(like|similar|related)\b/i,
    /\b(not\s+sure|not\s+decided|haven'?t\s+decided|yet\s+to\s+decide)\b/i,
    /\b(will\s+confirm|confirm\s+later|let\s+you\s+know|get\s+back)\b/i,
  ];

  // Vague duration/time patterns that need a number
  const VAGUE_TIME_PATTERNS = [
    /\b(short|long|brief|quick|fast|slow|medium|moderate)\b/i,
    /\b(a\s+few|several|some|many|lots\s+of)\b/i,
    /\b(asap|soon|quickly|urgently|immediately|whenever|sometime)\b/i,
  ];

  // Specific number/date patterns (positive indicators)
  const SPECIFIC_NUMBER_PATTERN = /\b(\d+[\.,]?\d*)\b/;
  const SPECIFIC_DATE_PATTERN = /\b(\d{1,2}[\/\-\.]\d{1,2}([\/\-\.]\d{2,4})?|(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2}(,?\s*\d{4})?|\d{4}-\d{2}-\d{2})\b/i;
  const SPECIFIC_CURRENCY_PATTERN = /[\$£€₹¥₩]\s*[\d,]+|[\d,]+\s*(dollars?|usd|gbp|eur|inr|rupees?|pounds?|euros?)/i;

  // Clear platform patterns
  const PLATFORM_PATTERNS = {
    ios: /\b(ios|iphone|ipad|apple)\b/i,
    android: /\b(android|google\s+play)\b/i,
    web: /\b(web|browser|website|online|desktop)\b/i,
    both: /\b(both|ios\s+and\s+android|android\s+and\s+ios|cross[\s-]?platform|all\s+platforms?)\b/i,
  };

  // Clear colour patterns
  const COLOUR_PATTERN = /\b(red|blue|green|yellow|orange|purple|pink|black|white|grey|gray|navy|teal|brown|gold|silver|maroon|cyan|magenta|violet|indigo|coral|turquoise|beige|cream|ivory|lavender|#[0-9a-f]{3,6})\b/i;

  // Clear yes/no for binary questions
  const YES_PATTERN = /^(yes|yeah|yep|yup|absolutely|definitely|certainly|of course|confirmed|agreed|correct|that'?s right|affirmative|sure|please include|include it|we want|we need|we do)\b/i;
  const NO_PATTERN = /^(no|nope|nah|not really|negative|not needed|not required|exclude|skip|omit|leave out|don'?t include|we don'?t need|we won'?t|not for now|not at this stage)\b/i;

  // Exclusion patterns
  const EXCLUSION_PATTERNS = [
    /\b(don'?t|do\s+not|not|no|without|exclude[sd]?|remove[sd]?|avoid|skip|omit|leave\s+out|not\s+needed|not\s+required|won'?t\s+need|not\s+at\s+this\s+stage|not\s+for\s+now)\b/i,
  ];

  // ---------------------------------------------------------------------------
  // Core processing functions
  // ---------------------------------------------------------------------------

  /**
   * Process a free-text answer for a given question.
   *
   * @param {string} rawAnswer — the freelancer's typed answer
   * @param {object} question  — the question object from QuestionGenerator
   * @param {object} analysisResult — the Stage 1 result (for contradiction checking)
   * @returns {ProcessedAnswer}
   */
  function process(rawAnswer, question, analysisResult) {
    const answer = rawAnswer ? rawAnswer.trim() : '';

    // ── Skipped ──────────────────────────────────────────────────────────────
    if (!answer || answer.length === 0) {
      return {
        status: 'skipped',
        value: null,
        issue: null,
        followUpText: null,
        briefEntry: null,
      };
    }

    const findingId = question.sourceFinding ? question.sourceFinding.id : null;

    // ── Check for explicit exclusion first ────────────────────────────────────
    if (isExplicitExclusion(answer, question)) {
      return {
        status: 'excluded',
        value: answer,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: question.sourceFinding ? question.sourceFinding.label : 'Requirement',
          value: `Explicitly excluded by freelancer: "${answer}"`,
          source: 'clarification',
          classification: 'excluded',
        },
      };
    }

    // ── Check for contradiction with Stage 1 confirmed findings ──────────────
    const contradiction = checkContradiction(answer, question, analysisResult);
    if (contradiction) {
      return {
        status: 'contradictory',
        value: answer,
        issue: contradiction.issue,
        followUpText: contradiction.followUp,
        briefEntry: null,
      };
    }

    // ── Route to domain-specific or generic processor ─────────────────────────
    switch (findingId) {
      case 'page_count':
        return processPageCount(answer, question, analysisResult);
      case 'deadline':
      case 'timeline':
        return processDeadline(answer, question);
      case 'budget':
        return processBudget(answer, question);
      case 'platform':
        return processPlatform(answer, question);
      case 'colour_preference':
      case 'colour_scheme':
        return processColour(answer, question);
      case 'content_responsibility':
        return processBinary(answer, question, 'Content will be provided by the client.', 'Content creation is included in the project scope.');
      case 'responsive':
        return processBinary(answer, question, 'Responsive/mobile design is required.', 'Responsive design is not required.');
      case 'video_duration':
      case 'duration':
        return processDuration(answer, question);
      case 'word_count':
        return processWordCount(answer, question);
      case 'slide_count':
        return processSlideCount(answer, question);
      default:
        return processGeneric(answer, question);
    }
  }

  // ---------------------------------------------------------------------------
  // Specific processors
  // ---------------------------------------------------------------------------

  function processPageCount(answer, question, analysisResult) {
    // Extract a number
    const wordToNum = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
    const wordMatch = answer.toLowerCase().match(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/);
    const numMatch = answer.match(/\b(\d+)\b/);

    let count = null;
    if (wordMatch) count = wordToNum[wordMatch[1]];
    else if (numMatch) count = parseInt(numMatch[1]);

    if (count === null) {
      return {
        status: 'incomplete',
        value: answer,
        issue: 'The answer does not include a specific page count.',
        followUpText: 'How many pages does the website need? Please provide an exact number.',
        briefEntry: null,
      };
    }

    // Check contradiction with Stage 1 confirmed page count
    if (analysisResult) {
      const confirmedPage = analysisResult.findings.confirmed.find(f => f.id === 'page_count');
      if (confirmedPage && confirmedPage.detail) {
        const existingCount = extractNumberFromText(confirmedPage.detail);
        if (existingCount !== null && existingCount !== count) {
          return {
            status: 'contradictory',
            value: answer,
            issue: `This answer (${count} pages) conflicts with the original request which specified ${existingCount} pages.`,
            followUpText: `The original request mentioned ${existingCount} pages, but your answer says ${count} pages. Which is correct?`,
            briefEntry: null,
          };
        }
      }
    }

    return {
      status: 'clear',
      value: `${count} pages`,
      issue: null,
      followUpText: null,
      briefEntry: {
        label: 'Number of Pages',
        value: `${count} pages`,
        source: 'clarification',
        classification: 'confirmed',
      },
    };
  }

  function processDeadline(answer, question) {
    // Check for a specific date
    const hasDate = SPECIFIC_DATE_PATTERN.test(answer);
    const hasNumber = SPECIFIC_NUMBER_PATTERN.test(answer);
    const hasTimeUnit = /\b(day|week|month|year)s?\b/i.test(answer);

    if (hasDate) {
      const dateMatch = answer.match(SPECIFIC_DATE_PATTERN);
      return {
        status: 'clear',
        value: dateMatch ? dateMatch[0] : answer,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: 'Project Deadline',
          value: dateMatch ? dateMatch[0] : answer,
          source: 'clarification',
          classification: 'confirmed',
        },
      };
    }

    if (hasNumber && hasTimeUnit) {
      // e.g. "2 weeks", "30 days"
      const match = answer.match(/(\d+)\s*(day|week|month)s?/i);
      const value = match ? match[0] : answer;
      return {
        status: 'clear',
        value,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: 'Project Deadline',
          value,
          source: 'clarification',
          classification: 'confirmed',
        },
      };
    }

    // Check for vague time expressions
    const isVague = VAGUE_TIME_PATTERNS.some(p => p.test(answer)) ||
                    /\b(next\s+month|next\s+week|soon|quickly|asap|urgently)\b/i.test(answer);

    if (isVague) {
      return {
        status: 'incomplete',
        value: answer,
        issue: `"${answer}" does not provide a specific deadline. A vague timeframe cannot be used for scheduling.`,
        followUpText: 'Please provide a specific date or number of days/weeks for the deadline.',
        briefEntry: null,
      };
    }

    // Generic incomplete
    return {
      status: 'incomplete',
      value: answer,
      issue: 'The deadline answer does not include a specific date or duration.',
      followUpText: 'Please provide a specific delivery date (e.g. "15 March") or a duration (e.g. "3 weeks").',
      briefEntry: null,
    };
  }

  function processBudget(answer, question) {
    const hasAmount = SPECIFIC_CURRENCY_PATTERN.test(answer);

    if (hasAmount) {
      const match = answer.match(SPECIFIC_CURRENCY_PATTERN);
      const value = match ? match[0] : answer;
      return {
        status: 'clear',
        value,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: 'Project Budget',
          value,
          source: 'clarification',
          classification: 'confirmed',
        },
      };
    }

    // Check for negotiable/flexible
    if (/\b(flexible|negotiable|discuss|open|tbd)\b/i.test(answer)) {
      return {
        status: 'incomplete',
        value: answer,
        issue: 'The budget is described as flexible without an amount. A range or ceiling is needed for accurate scoping.',
        followUpText: 'Can you provide an approximate budget range, even a rough ceiling? For example: "Up to £2,000" or "₹15,000–₹25,000".',
        briefEntry: {
          label: 'Project Budget',
          value: `${answer} (to be confirmed)`,
          source: 'clarification',
          classification: 'unclear',
        },
      };
    }

    // Check for number without currency
    const numMatch = answer.match(/\b([\d,]+)\b/);
    if (numMatch) {
      return {
        status: 'incomplete',
        value: answer,
        issue: 'A budget figure was provided but the currency is not specified.',
        followUpText: 'What currency is the budget in?',
        briefEntry: null,
      };
    }

    return {
      status: 'incomplete',
      value: answer,
      issue: 'The budget answer does not include a specific amount.',
      followUpText: 'Please provide a specific budget amount with currency.',
      briefEntry: null,
    };
  }

  function processPlatform(answer, question) {
    const lower = answer.toLowerCase();
    const detected = [];

    if (PLATFORM_PATTERNS.both.test(lower)) {
      detected.push('iOS', 'Android');
    } else {
      if (PLATFORM_PATTERNS.ios.test(lower)) detected.push('iOS');
      if (PLATFORM_PATTERNS.android.test(lower)) detected.push('Android');
      if (PLATFORM_PATTERNS.web.test(lower)) detected.push('Web');
    }

    if (detected.length > 0) {
      const value = detected.join(' and ');
      return {
        status: 'clear',
        value,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: 'Target Platform',
          value,
          source: 'clarification',
          classification: 'confirmed',
        },
      };
    }

    return {
      status: 'ambiguous',
      value: answer,
      issue: 'The platform could not be identified from the answer. Expected: iOS, Android, Web, or Both.',
      followUpText: 'Please specify the required platforms: iOS, Android, both, or web?',
      briefEntry: null,
    };
  }

  function processColour(answer, question) {
    const matches = answer.match(new RegExp(COLOUR_PATTERN.source, 'gi'));
    const hexMatches = answer.match(/#[0-9a-f]{3,6}/gi);
    const allColours = [...(matches || []), ...(hexMatches || [])];

    if (allColours.length > 0) {
      const value = allColours.join(', ');
      return {
        status: 'clear',
        value,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: 'Colour Preferences',
          value,
          source: 'clarification',
          classification: 'confirmed',
        },
      };
    }

    // Vague colour answer
    if (isVague(answer)) {
      return {
        status: 'ambiguous',
        value: answer,
        issue: 'The colour preference is too vague to use as a design specification.',
        followUpText: 'Can you name specific colours or provide hex codes? For example: "Navy blue (#1A2E50) and white".',
        briefEntry: null,
      };
    }

    // Non-standard but potentially valid (e.g. "earth tones", "pastels")
    return {
      status: 'clear',
      value: answer,
      issue: null,
      followUpText: null,
      briefEntry: {
        label: 'Colour Preferences',
        value: answer,
        source: 'clarification',
        classification: 'confirmed',
      },
    };
  }

  function processBinary(answer, question, yesValue, noValue) {
    if (YES_PATTERN.test(answer)) {
      return {
        status: 'clear',
        value: yesValue,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: question.sourceFinding ? question.sourceFinding.label : 'Requirement',
          value: yesValue,
          source: 'clarification',
          classification: 'confirmed',
        },
      };
    }

    if (NO_PATTERN.test(answer)) {
      return {
        status: 'excluded',
        value: noValue,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: question.sourceFinding ? question.sourceFinding.label : 'Requirement',
          value: noValue,
          source: 'clarification',
          classification: 'excluded',
        },
      };
    }

    // Has enough content — treat as clear with the raw answer
    if (answer.length > 5) {
      return {
        status: 'clear',
        value: answer,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: question.sourceFinding ? question.sourceFinding.label : 'Requirement',
          value: answer,
          source: 'clarification',
          classification: 'confirmed',
        },
      };
    }

    return {
      status: 'incomplete',
      value: answer,
      issue: 'The answer is too brief to use reliably.',
      followUpText: 'Please provide a more complete answer.',
      briefEntry: null,
    };
  }

  function processDuration(answer, question) {
    // Look for a specific number + time unit
    const specificMatch = answer.match(/(\d+)\s*(?:to\s*(\d+)\s*)?(second|minute|hour)s?/i);
    if (specificMatch) {
      return {
        status: 'clear',
        value: specificMatch[0],
        issue: null,
        followUpText: null,
        briefEntry: {
          label: 'Duration',
          value: specificMatch[0],
          source: 'clarification',
          classification: 'confirmed',
        },
      };
    }

    // Vague ("short", "long", "brief")
    if (VAGUE_TIME_PATTERNS.some(p => p.test(answer)) && !SPECIFIC_NUMBER_PATTERN.test(answer)) {
      return {
        status: 'incomplete',
        value: answer,
        issue: `"${answer}" is too vague to use as a duration specification. A number in seconds or minutes is needed.`,
        followUpText: 'Please provide a specific duration in seconds or minutes. For example: "30 seconds" or "2–3 minutes".',
        briefEntry: null,
      };
    }

    // Has a number, no time unit — ask for clarification
    if (SPECIFIC_NUMBER_PATTERN.test(answer) && !/second|minute|hour/i.test(answer)) {
      const num = answer.match(/(\d+)/)[1];
      return {
        status: 'incomplete',
        value: answer,
        issue: `A duration of "${num}" was mentioned but the unit (seconds or minutes) is not specified.`,
        followUpText: `Is that ${num} seconds or ${num} minutes?`,
        briefEntry: null,
      };
    }

    return processGeneric(answer, question);
  }

  function processWordCount(answer, question) {
    const match = answer.match(/(\d[\d,]*)\s*(?:word|wrd|w)s?/i) || answer.match(/\b(\d[\d,]*)\b/);
    if (match) {
      const count = parseInt(match[1].replace(',', ''));
      return {
        status: 'clear',
        value: `${count} words`,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: 'Word Count',
          value: `${count} words per piece`,
          source: 'clarification',
          classification: 'confirmed',
        },
      };
    }

    // Range answer (e.g. "500–800 words")
    const rangeMatch = answer.match(/(\d+)\s*[-–to]+\s*(\d+)\s*words?/i);
    if (rangeMatch) {
      const value = `${rangeMatch[1]}–${rangeMatch[2]} words`;
      return {
        status: 'clear',
        value,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: 'Word Count',
          value,
          source: 'clarification',
          classification: 'confirmed',
        },
      };
    }

    if (isVague(answer)) {
      return {
        status: 'incomplete',
        value: answer,
        issue: 'The word count answer does not include a specific number.',
        followUpText: 'Please provide an approximate word count per piece. For example: "500 words" or "800–1000 words".',
        briefEntry: null,
      };
    }

    return processGeneric(answer, question);
  }

  function processSlideCount(answer, question) {
    const wordToNum = { one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, fifteen:15, twenty:20 };
    const wordMatch = answer.toLowerCase().match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty)\b/);
    const numMatch = answer.match(/\b(\d+)\b/);

    let count = null;
    if (wordMatch) count = wordToNum[wordMatch[1]];
    else if (numMatch) count = parseInt(numMatch[1]);

    if (count !== null) {
      return {
        status: 'clear',
        value: `${count} slides`,
        issue: null,
        followUpText: null,
        briefEntry: {
          label: 'Slide Count',
          value: `${count} slides`,
          source: 'clarification',
          classification: 'confirmed',
        },
      };
    }

    if (isVague(answer)) {
      return {
        status: 'incomplete',
        value: answer,
        issue: 'The slide count is not specific enough.',
        followUpText: 'How many slides are required? Please provide a number.',
        briefEntry: null,
      };
    }

    return processGeneric(answer, question);
  }

  /**
   * Generic processor for answers without a specific field type.
   */
  function processGeneric(answer, question) {
    if (answer.length < 3) {
      return {
        status: 'incomplete',
        value: answer,
        issue: 'The answer is too short to be useful.',
        followUpText: 'Please provide a more complete answer.',
        briefEntry: null,
      };
    }

    // Vague single-word answer
    if (isVague(answer) && answer.split(/\s+/).length <= 3) {
      return {
        status: 'ambiguous',
        value: answer,
        issue: `"${answer}" is too vague to use as a project requirement. More specific information is needed.`,
        followUpText: `Can you be more specific? What exactly do you mean by "${answer}"?`,
        briefEntry: null,
      };
    }

    // Answer is substantive — mark as clear
    const label = question.sourceFinding ? question.sourceFinding.label : 'Requirement';
    return {
      status: 'clear',
      value: answer,
      issue: null,
      followUpText: null,
      briefEntry: {
        label,
        value: answer,
        source: 'clarification',
        classification: 'confirmed',
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  function isVague(text) {
    const lower = text.toLowerCase().trim();
    for (const pat of VAGUE_PATTERNS) {
      if (pat.test(lower)) return true;
    }
    return false;
  }

  function isExplicitExclusion(answer, question) {
    const lower = answer.toLowerCase();
    // The exclusion word must appear early in the answer
    const first30 = lower.substring(0, 60);
    return EXCLUSION_PATTERNS.some(p => p.test(first30));
  }

  function checkContradiction(answer, question, analysisResult) {
    if (!analysisResult || !question.sourceFinding) return null;

    const findingId = question.sourceFinding.id;

    // Check page count contradiction
    if (findingId === 'page_count') {
      const confirmedPage = analysisResult.findings.confirmed.find(f => f.id === 'page_count');
      if (!confirmedPage || !confirmedPage.detail) return null;

      const existingCount = extractNumberFromText(confirmedPage.detail);
      const answerCount = extractNumberFromText(answer);

      if (existingCount !== null && answerCount !== null && existingCount !== answerCount) {
        return {
          issue: `This answer (${answerCount} pages) conflicts with the confirmed requirement from the original request (${existingCount} pages).`,
          followUp: `The original request specified ${existingCount} pages, but your answer says ${answerCount} pages. Please confirm which is correct.`,
        };
      }
    }

    // Check deadline contradiction
    if (findingId === 'deadline' || findingId === 'timeline') {
      const confirmedDeadline = analysisResult.findings.confirmed.find(f => f.id === 'deadline');
      if (confirmedDeadline && confirmedDeadline.detail) {
        // Only flag if answer contains a conflicting specific date (not just more info)
        const hasSpecificDate = SPECIFIC_DATE_PATTERN.test(answer);
        if (hasSpecificDate) {
          // Both have specific dates — could be conflict, but we can't reliably compare
          // Only flag if they clearly differ (different months mentioned)
          // Leave this to manual review; do not over-flag
        }
      }
    }

    return null;
  }

  function extractNumberFromText(text) {
    if (!text) return null;
    const wordToNum = { one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10 };
    const lower = text.toLowerCase();
    for (const [word, num] of Object.entries(wordToNum)) {
      if (lower.includes(word)) return num;
    }
    const match = text.match(/\b(\d+)\b/);
    return match ? parseInt(match[1]) : null;
  }

  return { process };

})();
