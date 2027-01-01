/**
 * classifier.js
 * Classifies each extracted requirement as CONFIRMED, UNCLEAR, MISSING, or EXCLUDED.
 * Implements negation detection, uncertainty detection, conditional detection,
 * contradiction detection, and contextual classification.
 */

const Classifier = (() => {

  // ---------------------------------------------------------------------------
  // Linguistic pattern sets
  // ---------------------------------------------------------------------------

  const NEGATION_PATTERNS = [
    /\bdo(?:es)?n'?t\s+(include|want|need|use|add|have|require)\b/i,
    /\bnot?\s+(include|want|need|use|add|have|required|necessary)\b/i,
    /\bno\s+\w/i,
    /\bwithout\s+\w/i,
    /\bexclude[sd]?\b/i,
    /\bremove[sd]?\b/i,
    /\bavoid[s]?\b/i,
    /\bnone\s+of\b/i,
    /\bplease\s+(?:do\s+not|don'?t)\b/i,
    /\bshould\s+not\b/i,
    /\bshouldn'?t\b/i,
    /\bmust\s+not\b/i,
    /\bmustn'?t\b/i,
    /\bnot\s+required\b/i,
    /\bnot\s+needed\b/i,
    /\bnot\s+necessary\b/i,
    /\bno\s+need\s+(for|to)\b/i,
    /\bwon'?t\s+need\b/i,
    /\bdon'?t\s+want\b/i,
  ];

  const UNCERTAINTY_PATTERNS = [
    /\bmaybe\b/i,
    /\bperhaps\b/i,
    /\bpossibly\b/i,
    /\bprobably\b/i,
    /\bmight\b/i,
    /\bcould\b/i,
    /\bwould\s+be\s+(nice|good|great|helpful)/i,
    /\bif\s+(possible|needed|required|time\s+permits)/i,
    /\bnot\s+sure\b/i,
    /\bunsure\b/i,
    /\bconsidering\b/i,
    /\bthinking\s+(about|of)\b/i,
    /\bwe\s+(?:might|may|could)\b/i,
    /\bi\s+(?:might|may|could)\b/i,
    /\boptional\b/i,
    /\bif\s+budget\s+(allows|permits)\b/i,
    /\blater\b/i,
    /\bin\s+the\s+future\b/i,
    /\bnot\s+confirmed\b/i,
    /\btbd\b/i,
    /\bto\s+be\s+decided\b/i,
    /\bto\s+be\s+confirmed\b/i,
    /\bdepending\s+on\b/i,
    /\bsubject\s+to\b/i,
    /\bwe\s+(?:are\s+)?(?:thinking|considering)\b/i,
    /\bsomething\s+like\b/i,
    /\bsort\s+of\b/i,
    /\bkind\s+of\b/i,
    /\ba\s+bit\b/i,
  ];

  const CONDITIONAL_PATTERNS = [
    /\bif\s+(we|you|it|there|the)\b/i,
    /\bprovided\s+that\b/i,
    /\bas\s+long\s+as\b/i,
    /\bonly\s+if\b/i,
    /\bwhen\s+(ready|available|possible|needed)\b/i,
    /\bdepending\s+on\b/i,
    /\bsubject\s+to\b/i,
    /\bin\s+case\b/i,
    /\bshould\s+(we|you|it)\b/i,
    /\bmay\s+(also|be\s+needed|be\s+required)\b/i,
    /\bmight\s+(also|be\s+needed|be\s+required)\b/i,
  ];

  // Vague quality descriptors that make a requirement unclear
  const VAGUE_QUALITY_DESCRIPTORS = [
    'modern', 'clean', 'professional', 'attractive', 'nice', 'good',
    'great', 'simple', 'minimal', 'minimalist', 'elegant', 'beautiful',
    'sleek', 'stylish', 'premium', 'luxurious', 'luxury', 'high-end',
    'creative', 'unique', 'innovative', 'impressive', 'wow', 'amazing',
    'intuitive', 'user-friendly', 'easy to use', 'fast', 'responsive',
    'dynamic', 'interactive', 'engaging', 'vibrant', 'bold', 'subtle',
    'sophisticated', 'trendy', 'contemporary', 'classic', 'timeless'
  ];

  // Vague time expressions
  const VAGUE_TIME_EXPRESSIONS = [
    'soon', 'quickly', 'fast', 'asap', 'as soon as possible',
    'urgently', 'immediately', 'quickly', 'in a rush', 'right away',
    'at the earliest', 'without delay'
  ];

  // ---------------------------------------------------------------------------
  // Core classification functions
  // ---------------------------------------------------------------------------

  /**
   * Determine if a sentence is a negation/exclusion statement.
   */
  function isNegation(sentence) {
    for (const pat of NEGATION_PATTERNS) {
      if (pat.test(sentence)) return true;
    }
    return false;
  }

  /**
   * Determine if a sentence expresses uncertainty.
   */
  function isUncertain(sentence) {
    for (const pat of UNCERTAINTY_PATTERNS) {
      if (pat.test(sentence)) return true;
    }
    return false;
  }

  /**
   * Determine if a sentence is conditional.
   */
  function isConditional(sentence) {
    for (const pat of CONDITIONAL_PATTERNS) {
      if (pat.test(sentence)) return true;
    }
    return false;
  }

  /**
   * Determine if a sentence contains vague quality descriptors.
   */
  function hasVagueDescriptors(sentence) {
    const lower = sentence.toLowerCase();
    for (const desc of VAGUE_QUALITY_DESCRIPTORS) {
      if (lower.includes(desc)) return { found: true, descriptor: desc };
    }
    return { found: false };
  }

  /**
   * Determine if a timeline expression is vague.
   */
  function hasVagueTimeline(sentence) {
    const lower = sentence.toLowerCase();
    for (const expr of VAGUE_TIME_EXPRESSIONS) {
      if (lower.includes(expr)) return true;
    }
    return false;
  }

  /**
   * Detect contradiction within a finding or across findings.
   * For example: "one-page website with five separate pages"
   */
  function detectContradictions(findings) {
    const contradictions = [];

    // ── One-page vs multi-page contradiction ──────────────────────────────────
    // Check all source sentences for both patterns in the same sentence
    const allTexts = [...new Set(findings.map(f => f.sourceSentence || f.text))];

    for (const sentence of allTexts) {
      const hasOnePage = /\bone[\s-]page\b/i.test(sentence) || /\b1[\s-]page\b/i.test(sentence);
      const hasMultiPage = /\b([2-9]|[1-9]\d+)\s*(?:separate\s+)?pages?\b/i.test(sentence) ||
                           /\b(two|three|four|five|six|seven|eight|nine|ten)\s+(?:separate\s+)?pages?\b/i.test(sentence);

      if (hasOnePage && hasMultiPage) {
        contradictions.push({
          type: 'contradiction',
          label: 'Conflicting Page Structure',
          id: 'contradiction_pages',
          text: sentence,
          explanation: 'The request describes a one-page website but also mentions multiple separate pages. This is contradictory and requires clarification before work begins.',
          quotations: [sentence],
          classification: 'unclear'
        });
      }
    }

    // ── Contradictions across multiple findings ────────────────────────────────
    const pageFindings = findings.filter(f => f.id === 'page_count');
    if (pageFindings.length >= 2) {
      const numbers = pageFindings.map(f => {
        const m = (f.text || '').match(/(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s*(?:page|pg)/i);
        if (!m) return null;
        const wordToNum = { one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10 };
        return isNaN(m[1]) ? (wordToNum[m[1].toLowerCase()] || null) : parseInt(m[1]);
      }).filter(n => n !== null);

      const uniqueNumbers = [...new Set(numbers)];
      if (uniqueNumbers.length >= 2 && !contradictions.some(c => c.id === 'contradiction_pages')) {
        contradictions.push({
          type: 'contradiction',
          label: 'Conflicting Page Count',
          id: 'contradiction_page_count',
          text: pageFindings.map(f => f.text).join(' | '),
          explanation: `The request mentions conflicting page counts: ${uniqueNumbers.join(' and ')} pages. This needs clarification before work begins.`,
          quotations: pageFindings.map(f => f.text),
          classification: 'unclear'
        });
      }
    }

    // ── Simple vs luxurious contradiction ─────────────────────────────────────
    for (const sentence of allTexts) {
      const hasSimple = /\bsimple\b/i.test(sentence);
      const hasLuxurious = /\bluxur(?:ious|y)\b/i.test(sentence);
      if (hasSimple && hasLuxurious) {
        contradictions.push({
          type: 'contradiction',
          label: 'Conflicting Design Expectations',
          id: 'contradiction_design',
          text: sentence,
          explanation: 'The request asks for a simple design but also a luxurious look. These are potentially conflicting expectations that need clarification.',
          quotations: [sentence],
          classification: 'unclear'
        });
      }
    }

    // De-duplicate contradictions
    const seen = new Set();
    return contradictions.filter(c => {
      if (seen.has(c.id)) return false;
      seen.add(c.id);
      return true;
    });
  }

  /**
   * Classify a single extracted requirement based on its text and source sentence.
   * Returns: 'confirmed' | 'unclear' | 'excluded'
   */
  function classifyRequirement(requirementText, sourceSentence) {
    const text = sourceSentence || requirementText;

    // Exclusion takes priority
    if (isNegation(text)) return 'excluded';

    // Contradiction / conditional / uncertain → unclear
    if (isUncertain(text)) return 'unclear';
    if (isConditional(text)) return 'unclear';

    // Vague quality descriptors alone are unclear
    const vague = hasVagueDescriptors(text);
    if (vague.found && !hasSpecificQuantifier(text)) return 'unclear';

    // Vague timeline
    if (hasVagueTimeline(text)) return 'unclear';

    return 'confirmed';
  }

  /**
   * Check if a sentence has a specific quantifier (number, date, etc.)
   * which would make an otherwise vague statement more concrete.
   */
  function hasSpecificQuantifier(sentence) {
    return (
      /\b\d+\b/.test(sentence) ||
      /\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(sentence) ||
      /\b\d{1,2}[\/\-.]\d{1,2}\b/.test(sentence)
    );
  }

  /**
   * Extract the negated subject from an exclusion sentence.
   * e.g. "Do not include a blog" → "Blog"
   */
  function extractExcludedSubject(sentence) {
    // Try various negation patterns to pull out the subject
    const patterns = [
      /(?:do(?:es)?n'?t|not|no|without|exclude[sd]?|remove[sd]?|avoid[s]?|should\s+not|must\s+not)\s+(?:include|use|add|have|require|need|want)?\s*(?:a|an|the)?\s+(.+?)(?:\s+(?:or|and)\s+|[.,;]|$)/i,
      /no\s+(?:a|an|the)?\s*(.+?)(?:\s+(?:or|and)\s+|[.,;]|$)/i,
      /(?:please\s+)?(?:do\s+not|don'?t)\s+(.+?)(?:[.,;]|$)/i,
    ];

    for (const pat of patterns) {
      const match = sentence.match(pat);
      if (match && match[1]) {
        let subject = match[1].trim();
        // Remove trailing filler
        subject = subject.replace(/\s+(at all|please|thanks|thank you)$/i, '');
        // Capitalise
        return subject.charAt(0).toUpperCase() + subject.slice(1);
      }
    }

    // Fallback: return trimmed sentence
    return sentence.trim();
  }

  return {
    isNegation,
    isUncertain,
    isConditional,
    hasVagueDescriptors,
    hasVagueTimeline,
    hasSpecificQuantifier,
    detectContradictions,
    classifyRequirement,
    extractExcludedSubject,
    VAGUE_QUALITY_DESCRIPTORS
  };

})();
