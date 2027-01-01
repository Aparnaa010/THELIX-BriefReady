/**
 * textProcessor.js
 * Responsible for splitting raw client text into structured segments
 * while preserving original wording and source positions.
 */

const TextProcessor = (() => {

  /**
   * Normalise whitespace without changing the actual words.
   */
  function normalise(text) {
    return text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .trim();
  }

  /**
   * Split text into sentences/clauses while preserving source offsets.
   * Returns: Array of { text: string, start: number, end: number }
   */
  function splitIntoSegments(rawText) {
    const text = normalise(rawText);
    const segments = [];

    // First split by newlines (paragraphs / bullet points)
    const lines = text.split('\n');
    let cursor = 0;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        cursor += line.length + 1; // +1 for the \n
        continue;
      }

      // Detect bullet/numbered list items and treat each as a segment
      if (/^(\s*[-•*]\s+|\s*\d+[.)]\s+)/.test(line)) {
        const content = trimmed.replace(/^[-•*\d.)]+\s*/, '');
        if (content) {
          const start = text.indexOf(content, cursor);
          segments.push({ text: content, start, end: start + content.length });
        }
        cursor += line.length + 1;
        continue;
      }

      // Split the line into sentences
      const lineSentences = splitSentences(trimmed);
      let lineCursor = cursor;

      for (const sent of lineSentences) {
        const start = text.indexOf(sent, lineCursor);
        if (start === -1) {
          cursor += line.length + 1;
          continue;
        }
        segments.push({ text: sent, start, end: start + sent.length });
        lineCursor = start + sent.length;
      }

      cursor += line.length + 1;
    }

    return segments;
  }

  /**
   * Split a single line/paragraph into sentences.
   * Handles abbreviations, decimal numbers, and common edge cases.
   */
  function splitSentences(text) {
    // Protect common abbreviations and decimal numbers from being split
    const protected_ = text
      .replace(/(\bMr\.)(\s)/gi, '$1__PROTECT__$2')
      .replace(/(\bMrs\.)(\s)/gi, '$1__PROTECT__$2')
      .replace(/(\bDr\.)(\s)/gi, '$1__PROTECT__$2')
      .replace(/(\bvs\.)(\s)/gi, '$1__PROTECT__$2')
      .replace(/(\betc\.)(\s)/gi, '$1__PROTECT__$2')
      .replace(/(\bi\.e\.)(\s)/gi, '$1__PROTECT__$2')
      .replace(/(\be\.g\.)(\s)/gi, '$1__PROTECT__$2')
      .replace(/(\d+)\.(\d+)/g, '$1__DECIMAL__$2');

    // Split on sentence-ending punctuation followed by a space and capital/digit
    const raw = protected_.split(/(?<=[.!?])\s+(?=[A-Z"'(\d])/);

    return raw.map(s =>
      s
        .replace(/__PROTECT__/g, '')
        .replace(/__DECIMAL__/g, '.')
        .trim()
    ).filter(s => s.length > 0);
  }

  /**
   * Extract clauses joined by conjunctions like "and", "but", "also", "plus".
   * Used downstream to isolate individual requirements within a sentence.
   */
  function splitIntoClauses(sentence) {
    // Split on coordinating conjunctions only when they appear between meaningful phrases
    // Be conservative — only split on ", and", ", but", "; ", " as well as ", " along with "
    const parts = sentence.split(
      /,\s+and\s+|,\s+but\s+|;\s+|\s+as well as\s+|\s+along with\s+/i
    );
    return parts.map(p => p.trim()).filter(p => p.length > 2);
  }

  /**
   * Tokenise a sentence into lower-case word tokens, stripping punctuation.
   */
  function tokenise(sentence) {
    return sentence
      .toLowerCase()
      .replace(/[^\w\s'-]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length > 0);
  }

  /**
   * Build a simple n-gram set for fuzzy matching.
   */
  function ngrams(tokens, n) {
    const result = [];
    for (let i = 0; i <= tokens.length - n; i++) {
      result.push(tokens.slice(i, i + n).join(' '));
    }
    return result;
  }

  /**
   * Find the best-matching substring in `source` for a given `phrase`.
   * Returns the original source excerpt (not a paraphrase).
   */
  function findSourceQuotation(phrase, rawText) {
    if (!phrase || !rawText) return null;
    const normPhrase = phrase.toLowerCase().replace(/\s+/g, ' ').trim();
    const normText = rawText.toLowerCase();

    // Exact substring match
    const idx = normText.indexOf(normPhrase);
    if (idx !== -1) {
      return rawText.substring(idx, idx + phrase.length);
    }

    // Partial match: find longest common window
    const words = normPhrase.split(' ');
    for (let len = words.length; len >= 2; len--) {
      for (let start = 0; start <= words.length - len; start++) {
        const sub = words.slice(start, start + len).join(' ');
        const si = normText.indexOf(sub);
        if (si !== -1) {
          // Expand to sentence boundary
          let s = si;
          let e = si + sub.length;
          while (s > 0 && rawText[s - 1] !== '.' && rawText[s - 1] !== '\n') s--;
          while (e < rawText.length && rawText[e] !== '.' && rawText[e] !== '\n') e++;
          return rawText.substring(s, e).trim();
        }
      }
    }

    return null;
  }

  return {
    normalise,
    splitIntoSegments,
    splitSentences,
    splitIntoClauses,
    tokenise,
    ngrams,
    findSourceQuotation
  };

})();
