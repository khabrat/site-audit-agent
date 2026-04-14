import * as cheerio from 'cheerio';
import type { CheckAgent, Finding, PageContext, PageResult, AuditConfig } from '../types.js';

export const layoutSemanticsAgent: CheckAgent = {
  name: 'layout-semantics',

  checkPage(ctx: PageContext, _config: AuditConfig): Finding[] {
    const findings: Finding[] = [];
    const $ = cheerio.load(ctx.html);

    // ─── Semantic HTML5 landmarks ─────────────────────────────
    const landmarks = {
      header: $('header').length,
      nav: $('nav').length,
      main: $('main').length,
      footer: $('footer').length,
    };

    if (landmarks.main === 0) {
      findings.push({
        id: 'layout-no-main',
        agent: 'layout-semantics',
        severity: 'high',
        engine: 'all',
        title: 'Missing <main> landmark',
        description: '<main> defines the primary content area. Essential for a11y and SEO parsers.',
        fix: 'Wrap the primary page content in a <main> tag.',
        url: ctx.url,
      });
    }
    if (landmarks.header === 0) {
      findings.push({
        id: 'layout-no-header',
        agent: 'layout-semantics',
        severity: 'medium',
        engine: 'all',
        title: 'Missing <header> element',
        description: 'Semantic <header> helps screen readers and search crawlers identify site navigation area.',
        fix: 'Wrap the site header/navigation in a <header> tag.',
        url: ctx.url,
      });
    }
    if (landmarks.nav === 0) {
      findings.push({
        id: 'layout-no-nav',
        agent: 'layout-semantics',
        severity: 'medium',
        engine: 'all',
        title: 'Missing <nav> element',
        description: 'Navigation should be wrapped in <nav> for accessibility.',
        fix: 'Wrap primary navigation links in a <nav> tag.',
        url: ctx.url,
      });
    }
    if (landmarks.footer === 0) {
      findings.push({
        id: 'layout-no-footer',
        agent: 'layout-semantics',
        severity: 'low',
        engine: 'all',
        title: 'Missing <footer> element',
        description: 'A semantic <footer> signals site-wide info (contacts, legal, nav).',
        fix: 'Add a <footer> with copyright, links, and contact info.',
        url: ctx.url,
      });
    }

    // ─── lang attribute ───────────────────────────────────────
    const lang = $('html').attr('lang');
    if (!lang) {
      findings.push({
        id: 'layout-no-lang',
        agent: 'layout-semantics',
        severity: 'high',
        engine: 'all',
        title: 'Missing lang attribute on <html>',
        description: 'The lang attribute is critical for screen readers and search engine language detection.',
        fix: 'Add lang="..." to the <html> tag matching the page language.',
        url: ctx.url,
      });
    }

    // ─── Viewport ─────────────────────────────────────────────
    const viewport = $('meta[name="viewport"]').attr('content');
    if (!viewport) {
      findings.push({
        id: 'layout-no-viewport',
        agent: 'layout-semantics',
        severity: 'critical',
        engine: 'all',
        title: 'Missing viewport meta tag',
        description: 'Without viewport meta, mobile rendering will default to desktop width.',
        fix: 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.',
        url: ctx.url,
      });
    }

    // ─── Images without alt ───────────────────────────────────
    const imgsNoAlt: string[] = [];
    $('img').each((_, el) => {
      const alt = $(el).attr('alt');
      if (alt === undefined || alt === null) {
        const src = $(el).attr('src') ?? '(inline)';
        imgsNoAlt.push(src);
      }
    });
    if (imgsNoAlt.length > 0) {
      findings.push({
        id: 'layout-img-no-alt',
        agent: 'layout-semantics',
        severity: 'high',
        engine: 'all',
        title: `${imgsNoAlt.length} image(s) missing alt attribute`,
        description: 'Alt text is required for accessibility and image SEO.',
        fix: 'Add descriptive alt text to every <img>. Use alt="" only for decorative images.',
        url: ctx.url,
        evidence: imgsNoAlt.slice(0, 5).join(', '),
      });
    }

    // ─── Link text quality ────────────────────────────────────
    const badLinkTexts = ['click here', 'here', 'read more', 'more', 'link', 'подробнее', 'тут', 'здесь'];
    const poorLinks: string[] = [];
    $('a').each((_, el) => {
      const text = $(el).text().trim().toLowerCase();
      if (badLinkTexts.includes(text)) {
        poorLinks.push(text);
      }
    });
    if (poorLinks.length > 0) {
      findings.push({
        id: 'layout-poor-link-text',
        agent: 'layout-semantics',
        severity: 'medium',
        engine: 'all',
        title: `${poorLinks.length} link(s) with non-descriptive anchor text`,
        description: 'Anchor text like "click here" provides no context for search engines or screen readers.',
        fix: 'Replace generic link text with descriptive phrases that explain the link destination.',
        url: ctx.url,
        evidence: [...new Set(poorLinks)].slice(0, 5).join(', '),
      });
    }

    // ─── Excessive div nesting ────────────────────────────────
    let maxDepth = 0;
    function measureDepth(el: unknown, depth: number) {
      const node = el as Record<string, unknown>;
      if (node.tagName === 'div') {
        depth++;
        if (depth > maxDepth) maxDepth = depth;
      }
      const children = node.children as unknown[] | undefined;
      if (children) {
        for (const child of children) {
          measureDepth(child, depth);
        }
      }
    }
    const body = $('body')[0];
    if (body) measureDepth(body, 0);

    if (maxDepth > 12) {
      findings.push({
        id: 'layout-deep-nesting',
        agent: 'layout-semantics',
        severity: 'low',
        engine: 'all',
        title: `Deep div nesting (${maxDepth} levels)`,
        description: 'Excessive nesting increases DOM complexity, hurts performance and maintainability.',
        fix: 'Flatten the DOM structure. Use CSS Grid/Flexbox instead of wrapper divs.',
        url: ctx.url,
        evidence: `Max div depth: ${maxDepth}`,
      });
    }

    // ─── Form labels ──────────────────────────────────────────
    const inputsWithoutLabel: string[] = [];
    $('input, select, textarea').each((_, el) => {
      const id = $(el).attr('id');
      const ariaLabel = $(el).attr('aria-label');
      const ariaLabelledBy = $(el).attr('aria-labelledby');
      const type = $(el).attr('type');
      if (type === 'hidden' || type === 'submit' || type === 'button') return;
      if (!ariaLabel && !ariaLabelledBy && (!id || $(`label[for="${id}"]`).length === 0)) {
        inputsWithoutLabel.push(id || $(el).attr('name') || type || 'unknown');
      }
    });
    if (inputsWithoutLabel.length > 0) {
      findings.push({
        id: 'layout-form-no-label',
        agent: 'layout-semantics',
        severity: 'medium',
        engine: 'all',
        title: `${inputsWithoutLabel.length} form input(s) without labels`,
        description: 'Form inputs need associated labels for accessibility.',
        fix: 'Add <label for="..."> or aria-label to each input.',
        url: ctx.url,
        evidence: inputsWithoutLabel.slice(0, 5).join(', '),
      });
    }

    // ─── Inline styles overuse ────────────────────────────────
    const inlineStyleCount = $('[style]').length;
    if (inlineStyleCount > 20) {
      findings.push({
        id: 'layout-inline-styles',
        agent: 'layout-semantics',
        severity: 'low',
        engine: 'all',
        title: `Excessive inline styles (${inlineStyleCount} elements)`,
        description: 'Inline styles hurt maintainability and increase HTML weight.',
        fix: 'Move inline styles to CSS classes.',
        url: ctx.url,
      });
    }

    return findings;
  },

  checkSite(_pages: PageResult[], _config: AuditConfig): Finding[] {
    return [];
  },
};
