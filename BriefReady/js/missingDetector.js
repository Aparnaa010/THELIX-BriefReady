/**
 * missingDetector.js
 * Determines which important information is absent from the client's request.
 * Uses project domain and already-confirmed facts to avoid false positives.
 */

const MissingDetector = (() => {

  /**
   * Determine which fields are missing given:
   * - domainId: the detected project domain
   * - confirmedFindings: array of confirmed finding objects
   * - unclearFindings: array of unclear finding objects
   * - context: context object from ContextDetector
   * - rawText: original client message
   */
  function detectMissing(domainId, confirmedFindings, unclearFindings, context, rawText) {
    const { domainFields, universal } = ContextDetector.getRelevantMissingFields(domainId);
    const allText = rawText.toLowerCase();
    const confirmedIds = new Set();
    const allFindings = [...confirmedFindings, ...unclearFindings];
    const missingItems = [];

    // Helper: check if a field's concept is already covered
    function isCovered(fieldId, coverageKeywords) {
      // Check against confirmed/unclear finding labels
      for (const f of allFindings) {
        const fLabel = (f.label || f.title || '').toLowerCase();
        for (const kw of coverageKeywords) {
          if (fLabel.includes(kw.toLowerCase())) return true;
        }
      }
      // Check raw text
      for (const kw of coverageKeywords) {
        if (allText.includes(kw.toLowerCase())) return true;
      }
      return false;
    }

    // Field-specific coverage checks
    const fieldCoverage = {
      // Universal
      timeline: () => {
        // Only consider covered if a specific (non-vague) deadline was confirmed
        if (!context.hasTimeline) return false;
        if (context.timelineVague) return false;
        // Check if a confirmed deadline finding exists
        return allFindings.some(f => f.id === 'deadline' && f.classification !== 'unclear');
      },
      budget: () => context.hasBudget,
      revisions: () => isCovered('revisions', ['revision', 'amend', 'change', 'iteration', 'round']),

      // Website
      page_count: () => isCovered('page_count', ['page', 'pages']),
      content_responsibility: () => isCovered('content_responsibility', ['content', 'copy', 'text', 'images', 'photos', 'write']),
      hosting_domain: () => isCovered('hosting_domain', ['hosting', 'host', 'domain', 'server', 'deploy']),
      brand_assets: () => isCovered('brand_assets', ['logo', 'brand', 'colour', 'color', 'font', 'typography']),
      responsive: () => isCovered('responsive', ['responsive', 'mobile', 'tablet']),

      // Mobile app
      platform: () => isCovered('platform', ['ios', 'android', 'platform', 'iphone', 'ipad']) || context.hasPlatform,
      auth: () => isCovered('auth', ['login', 'registration', 'sign in', 'signup', 'sign up', 'authentication', 'account']),
      backend: () => isCovered('backend', ['backend', 'server', 'api', 'database', 'backend']),
      monetisation: () => isCovered('monetisation', ['free', 'paid', 'subscription', 'payment', 'monetis', 'monetiz', 'premium']),

      // Logo / branding
      brand_personality: () => isCovered('brand_personality', ['brand value', 'personality', 'brand voice', 'tone', 'character']),
      colour_preference: () => isCovered('colour_preference', ['colour', 'color', 'palette', 'scheme']),
      file_formats: () => isCovered('file_formats', ['png', 'svg', 'pdf', 'ai', 'eps', 'format', 'file']),
      concepts: () => isCovered('concepts', ['concept', 'option', 'variation', 'draft']),
      brand_guide: () => isCovered('brand_guide', ['brand guide', 'brand guidelines', 'style guide', 'brand manual']),

      // Graphic design
      dimensions: () => isCovered('dimensions', ['size', 'dimension', 'width', 'height', 'px', 'cm', 'mm', 'inch', 'pixel']),
      variations: () => isCovered('variations', ['variation', 'version', 'option', 'concept']),

      // UI/UX
      screens: () => isCovered('screens', ['screen', 'view', 'page', 'flow', 'wireframe']),
      design_system: () => isCovered('design_system', ['design system', 'component', 'style guide', 'brand guide']),
      prototype: () => isCovered('prototype', ['prototype', 'interactive', 'clickable', 'wireframe', 'mockup']),

      // Video editing
      footage_format: () => isCovered('footage_format', ['footage', 'raw', 'source', 'file', 'mp4', 'mov', 'format']),
      output_format: () => isCovered('output_format', ['output', 'export', 'mp4', 'format', 'resolution', '1080']),
      music_rights: () => isCovered('music_rights', ['music', 'audio', 'sound', 'track']),
      video_duration: () => isCovered('video_duration', ['second', 'minute', 'duration', 'length', 'long', '30 sec', 'around']),

      // Animation
      duration: () => isCovered('duration', ['second', 'minute', 'duration', 'length', 'long']),
      style: () => isCovered('style', ['2d', '3d', 'motion', 'character', 'style', 'animation type']),
      voiceover: () => isCovered('voiceover', ['voice', 'voiceover', 'narration', 'audio', 'sound']),

      // Content writing
      word_count: () => isCovered('word_count', ['word', 'words', 'length', 'count', 'words per']),
      tone_voice: () => isCovered('tone_voice', ['tone', 'voice', 'formal', 'casual', 'conversational', 'style']),
      seo_keywords: () => isCovered('seo_keywords', ['seo', 'keyword', 'search', 'optimis', 'optimiz']),
      references: () => isCovered('references', ['source', 'reference', 'research', 'data']),

      // Digital marketing
      target_audience: () => isCovered('target_audience', ['audience', 'demographic', 'target', 'customer']),
      ad_budget: () => isCovered('ad_budget', ['ad budget', 'media budget', 'advertising budget', 'spend']),
      kpis: () => isCovered('kpis', ['kpi', 'metric', 'goal', 'objective', 'result', 'roi']),
      channels: () => isCovered('channels', ['channel', 'platform', 'instagram', 'facebook', 'google', 'tiktok']),

      // Social media
      platforms: () => isCovered('platforms', ['instagram', 'facebook', 'twitter', 'linkedin', 'tiktok', 'platform']),
      post_frequency: () => isCovered('post_frequency', ['post', 'frequency', 'per week', 'per month', 'daily', 'weekly']),
      content_creation: () => isCovered('content_creation', ['create', 'produce', 'design', 'content creation', 'schedule']),

      // Data analysis
      dataset: () => isCovered('dataset', ['data', 'dataset', 'spreadsheet', 'csv', 'database', 'excel']),
      output_format: () => isCovered('output_format', ['report', 'dashboard', 'chart', 'visual', 'export', 'output']),
      tools: () => isCovered('tools', ['excel', 'python', 'tableau', 'power bi', 'tool', 'software', 'r ']),
      analysis_scope: () => isCovered('analysis_scope', ['scope', 'analysis', 'depth', 'breadth', 'what to analyse']),

      // Software dev
      tech_stack: () => isCovered('tech_stack', ['stack', 'technology', 'framework', 'language', 'react', 'node', 'python', 'java']),
      integrations: () => isCovered('integrations', ['integration', 'api', 'third party', 'connect']),
      security: () => isCovered('security', ['security', 'secure', 'authentication', 'authorisation', 'encryption']),
      scalability: () => isCovered('scalability', ['scalab', 'scale', 'users', 'load', 'traffic']),

      // Presentation
      slide_count: () => isCovered('slide_count', ['slide', 'page', 'slides']),
      content: () => isCovered('content', ['content', 'text', 'copy', 'script', 'write']),

      // Consulting
      scope: () => isCovered('scope', ['scope', 'coverage', 'area', 'topic', 'subject']),
      deliverables: () => isCovered('deliverables', ['deliverable', 'output', 'report', 'document', 'result']),
      data_access: () => isCovered('data_access', ['data', 'access', 'information', 'material', 'resource']),

      // E-commerce
      product_count: () => isCovered('product_count', ['product', 'item', 'sku', 'catalogue', 'catalog']),
      payment_gateway: () => isCovered('payment_gateway', ['payment', 'gateway', 'paypal', 'stripe', 'razorpay']),
      shipping: () => isCovered('shipping', ['shipping', 'delivery', 'dispatch', 'courier']),
    };

    // Evaluate universal fields
    for (const field of universal) {
      const checker = fieldCoverage[field.id];
      if (checker && !checker()) {
        // If timeline is mentioned but vague, keep it as missing (deadline not confirmed)
        if (field.id === 'timeline' && context.hasTimeline && !context.timelineVague) continue;
        if (field.id === 'budget' && context.hasBudget) continue;

        missingItems.push({
          classification: 'missing',
          label: field.label,
          id: field.id,
          reason: field.reason,
          explanation: `${field.reason} This was not specified in the original request.`,
          quotations: []
        });
      }
    }

    // Evaluate domain-specific fields
    for (const field of domainFields) {
      const checker = fieldCoverage[field.id];
      if (checker && !checker()) {
        missingItems.push({
          classification: 'missing',
          label: field.label,
          id: field.id,
          reason: field.reason,
          explanation: `${field.reason} This was not specified in the original request.`,
          quotations: []
        });
      }
    }

    // De-duplicate by id
    const seen = new Set();
    return missingItems.filter(item => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }

  return { detectMissing };

})();
