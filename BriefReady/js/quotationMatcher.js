/**
 * quotationMatcher.js
 * Matches extracted findings back to the exact original text.
 * Never fabricates or paraphrases quotations.
 */

const QuotationMatcher = (() => {

  /**
   * Find the exact source sentence(s) in `rawText` that support a given
   * requirement concept described by `keywords`.
   *
   * Returns an array of exact strings from rawText.
   */
  function findExactQuotations(keywords, segments, rawText) {
    if (!keywords || keywords.length === 0) return [];

    const results = [];
    const lower = (s) => s.toLowerCase();

    for (const seg of segments) {
      const segLower = lower(seg.text);
      let matched = false;

      for (const kw of keywords) {
        if (segLower.includes(lower(kw))) {
          matched = true;
          break;
        }
      }

      if (matched && !results.includes(seg.text)) {
        results.push(seg.text);
      }
    }

    return results;
  }

  /**
   * Given a requirement's title and the full text, find the most relevant
   * sentence from the original text. Returns the exact original string.
   */
  function matchRequirementToSource(requirementTitle, keywords, segments, rawText) {
    const quotations = findExactQuotations(keywords, segments, rawText);

    if (quotations.length > 0) return quotations;

    // Fallback: search raw text directly
    const titleWords = requirementTitle.toLowerCase().split(/\s+/).filter(w => w.length > 3);
    const fallback = findExactQuotations(titleWords, segments, rawText);

    return fallback;
  }

  /**
   * Build a QuotationRecord for a single finding.
   * This record is displayed in the UI as the source evidence.
   */
  function buildQuotationRecord(label, quotations, type = 'explicit') {
    return {
      label,
      quotations: quotations.filter(q => q && q.trim().length > 0),
      type // 'explicit' | 'inferred' | 'missing'
    };
  }

  /**
   * Format a quotation for display.
   * Never modifies the actual quoted text.
   */
  function formatQuotation(text) {
    if (!text) return '';
    // Trim whitespace only — do NOT change any words
    return text.trim();
  }

  return {
    findExactQuotations,
    matchRequirementToSource,
    buildQuotationRecord,
    formatQuotation
  };

})();
