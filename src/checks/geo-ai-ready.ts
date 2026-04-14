import * as cheerio from 'cheerio';
import type { CheckAgent, Finding, PageContext, PageResult, AuditConfig } from '../types.js';

/**
 * GEO / AI Search Readiness agent.
 * Checks how well a page is structured for AI answer engines
 * (Google SGE, ChatGPT, Perplexity, Claude search).
 */
export const geoAiReadyAgent: CheckAgent = {
  name: 'geo-ai',

  checkPage(ctx: PageContext, _config: AuditConfig): Finding[] {
    const findings: Finding[] = [];
    const $ = cheerio.load(ctx.html);

    // ─── FAQ blocks ───────────────────────────────────────────
    const hasFaqMarkup = ctx.html.includes('"FAQPage"') || ctx.html.includes('"@type":"FAQPage"');
    const hasQaPattern =
      $('details').length > 0 ||
      $('[itemtype*="Question"]').length > 0 ||
      $('h2, h3, h4')
        .filter((_, el) => {
          const text = $(el).text().trim();
          return text.endsWith('?') || text.startsWith('Как ') || text.startsWith('Что ') || text.toLowerCase().startsWith('how ') || text.toLowerCase().startsWith('what ');
        })
        .length > 0;

    if (!hasFaqMarkup && !hasQaPattern) {
      findings.push({
        id: 'geo-no-faq',
        agent: 'geo-ai',
        severity: 'medium',
        engine: 'ai_search',
        title: 'No FAQ or Q&A patterns detected',
        description: 'Pages with clear question-answer patterns are more likely to be cited by AI search.',
        fix: 'Add a FAQ section with question headings (H2/H3) and concise answers. Optionally add FAQPage JSON-LD.',
        url: ctx.url,
      });
    }

    if (hasQaPattern && !hasFaqMarkup) {
      findings.push({
        id: 'geo-faq-no-markup',
        agent: 'geo-ai',
        severity: 'low',
        engine: 'ai_search',
        title: 'Q&A content found but no FAQPage schema',
        description: 'Adding FAQPage JSON-LD markup to existing Q&A content strengthens visibility.',
        fix: 'Add FAQPage structured data markup matching the visible Q&A content.',
        url: ctx.url,
      });
    }

    // ─── Definition patterns ──────────────────────────────────
    const bodyText = $('body').text();
    const hasDefinitions =
      /\b(is|are|means|refers to|это|представляет собой|означает)\b/i.test(bodyText) &&
      $('h1, h2, h3').length > 0;

    if (!hasDefinitions && $('body').text().trim().length > 200) {
      findings.push({
        id: 'geo-no-definitions',
        agent: 'geo-ai',
        severity: 'low',
        engine: 'ai_search',
        title: 'No clear entity definitions found',
        description: 'Explicit definitions ("X is...", "X means...") help AI engines extract facts.',
        fix: 'Add a clear opening definition near the top: "Product/Service is a ... that helps ...".',
        url: ctx.url,
      });
    }

    // ─── Author attribution ───────────────────────────────────
    const hasAuthor =
      $('[rel="author"], .author, [itemprop="author"]').length > 0 ||
      ctx.html.includes('"author"');
    if (!hasAuthor) {
      findings.push({
        id: 'geo-no-author',
        agent: 'geo-ai',
        severity: 'medium',
        engine: 'ai_search',
        title: 'No author attribution found',
        description: 'Author info strengthens E-E-A-T and AI trust in content.',
        fix: 'Add visible author name/bio and author markup (Person schema or rel="author").',
        url: ctx.url,
      });
    }

    // ─── Date signals ─────────────────────────────────────────
    const hasDate =
      $('time[datetime]').length > 0 ||
      $('[itemprop="datePublished"], [itemprop="dateModified"]').length > 0 ||
      ctx.html.includes('"datePublished"') ||
      ctx.html.includes('"dateModified"');
    if (!hasDate) {
      findings.push({
        id: 'geo-no-date',
        agent: 'geo-ai',
        severity: 'medium',
        engine: 'ai_search',
        title: 'No publish/update date found',
        description: 'Dates help AI engines assess content freshness. Critical for E-E-A-T.',
        fix: 'Add a visible date and <time datetime="..."> tag. Include datePublished/dateModified in JSON-LD.',
        url: ctx.url,
      });
    }

    // ─── Concise paragraphs (AI-extractable) ──────────────────
    const paragraphs = $('p')
      .map((_, el) => $(el).text().trim())
      .get()
      .filter((t) => t.length > 30);

    const longParagraphs = paragraphs.filter((p) => p.split(/\s+/).length > 100);
    if (longParagraphs.length > paragraphs.length * 0.5 && paragraphs.length > 2) {
      findings.push({
        id: 'geo-long-paragraphs',
        agent: 'geo-ai',
        severity: 'medium',
        engine: 'ai_search',
        title: 'Most paragraphs are too long for AI extraction',
        description: 'AI engines prefer concise, self-contained paragraphs that answer one question.',
        fix: 'Break long paragraphs into 2–4 sentence chunks, each covering a single point.',
        url: ctx.url,
      });
    }

    // ─── Structured content signals ───────────────────────────
    const hasSteps =
      $('ol li').length >= 3 ||
      $('h2, h3').filter((_, el) => /step\s*\d|шаг\s*\d/i.test($(el).text())).length >= 2;
    const hasComparison = $('table').length > 0 || $('h2, h3').filter((_, el) => /vs\.?|сравнен/i.test($(el).text())).length > 0;

    const hasStructuredPatterns = hasSteps || hasComparison || hasFaqMarkup || hasQaPattern;
    if (!hasStructuredPatterns && $('body').text().trim().split(/\s+/).length > 300) {
      findings.push({
        id: 'geo-no-structured-patterns',
        agent: 'geo-ai',
        severity: 'medium',
        engine: 'ai_search',
        title: 'No AI-friendly content patterns detected',
        description: 'Steps, comparisons, FAQ, and how-to patterns are highly citable by AI engines.',
        fix: 'Add at least one structured pattern: numbered steps, comparison table, FAQ, or how-to guide.',
        url: ctx.url,
      });
    }

    // ─── Source/citation references ───────────────────────────
    const hasCitations =
      $('a[href*="doi.org"], a[href*="pubmed"], cite, blockquote[cite], .references, .sources').length > 0;
    if (!hasCitations && $('body').text().trim().split(/\s+/).length > 500) {
      findings.push({
        id: 'geo-no-citations',
        agent: 'geo-ai',
        severity: 'low',
        engine: 'ai_search',
        title: 'No source citations found',
        description: 'References to authoritative sources boost AI trust in content claims.',
        fix: 'Where applicable, link to authoritative sources and use <cite> or a references section.',
        url: ctx.url,
      });
    }

    return findings;
  },

  checkSite(pages: PageResult[], _config: AuditConfig): Finding[] {
    const findings: Finding[] = [];

    // Site-wide: no page has any AI-friendly patterns
    const pagesWithGeoFindings = pages.filter((p) =>
      p.findings.some((f) => f.agent === 'geo-ai' && f.severity !== 'info'),
    );
    if (pagesWithGeoFindings.length === pages.length && pages.length > 1) {
      findings.push({
        id: 'geo-site-not-ai-ready',
        agent: 'geo-ai',
        severity: 'high',
        engine: 'ai_search',
        title: 'Site has no AI-search-optimized pages',
        description: 'None of the analyzed pages have strong signals for AI citation (FAQ, definitions, structured answers).',
        fix: 'Prioritize adding FAQ sections, clear definitions, and structured content to key landing pages.',
      });
    }

    return findings;
  },
};
