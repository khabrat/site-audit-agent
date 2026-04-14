import * as cheerio from 'cheerio';
import type { CheckAgent, Finding, PageContext, PageResult, AuditConfig } from '../types.js';

export const contentQualityAgent: CheckAgent = {
  name: 'content-quality',

  checkPage(ctx: PageContext, _config: AuditConfig): Finding[] {
    const findings: Finding[] = [];
    const $ = cheerio.load(ctx.html);

    const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
    const words = bodyText.split(/\s+/).filter(Boolean);
    const wordCount = words.length;

    // ─── Thin content ─────────────────────────────────────────
    if (wordCount < 100) {
      findings.push({
        id: 'content-thin',
        agent: 'content-quality',
        severity: 'high',
        engine: 'all',
        title: 'Thin content',
        description: `Page has only ${wordCount} words. Search engines may consider this low-value.`,
        fix: 'Add substantive content that addresses the user intent for this page (300+ words for content pages).',
        url: ctx.url,
      });
    } else if (wordCount < 300) {
      findings.push({
        id: 'content-short',
        agent: 'content-quality',
        severity: 'medium',
        engine: 'all',
        title: 'Short content',
        description: `Page has ${wordCount} words. May struggle to rank for competitive queries.`,
        fix: 'Consider expanding content to 500+ words with useful detail.',
        url: ctx.url,
      });
    }

    // ─── Paragraphs analysis ──────────────────────────────────
    const paragraphs = $('p')
      .map((_, el) => $(el).text().trim())
      .get()
      .filter((t) => t.length > 20);

    if (paragraphs.length === 0 && wordCount > 100) {
      findings.push({
        id: 'content-no-paragraphs',
        agent: 'content-quality',
        severity: 'medium',
        engine: 'ai_search',
        title: 'Content not structured in paragraphs',
        description: 'Content without <p> tags is harder for AI to parse and extract answers from.',
        fix: 'Structure content using proper <p> tags for each logical paragraph.',
        url: ctx.url,
      });
    }

    // Giant paragraphs (wall of text)
    const giantParagraphs = paragraphs.filter((p) => p.split(/\s+/).length > 150);
    if (giantParagraphs.length > 0) {
      findings.push({
        id: 'content-wall-of-text',
        agent: 'content-quality',
        severity: 'medium',
        engine: 'all',
        title: `${giantParagraphs.length} paragraph(s) exceed 150 words`,
        description: 'Large text blocks are hard to read and skim. AI extractors prefer concise paragraphs.',
        fix: 'Break long paragraphs into 3–5 sentence chunks. Use subheadings to separate topics.',
        url: ctx.url,
      });
    }

    // ─── Heading to content ratio ─────────────────────────────
    const headingCount = $('h2, h3, h4').length;
    if (wordCount > 600 && headingCount < 2) {
      findings.push({
        id: 'content-few-headings',
        agent: 'content-quality',
        severity: 'medium',
        engine: 'all',
        title: 'Long content with few subheadings',
        description: `${wordCount} words but only ${headingCount} subheadings. Hard to scan.`,
        fix: 'Add H2/H3 subheadings every 200–300 words to organize content.',
        url: ctx.url,
      });
    }

    // ─── Lists and structured elements ────────────────────────
    const lists = $('ul, ol').length;
    const tables = $('table').length;
    if (wordCount > 500 && lists === 0 && tables === 0) {
      findings.push({
        id: 'content-no-lists',
        agent: 'content-quality',
        severity: 'low',
        engine: 'ai_search',
        title: 'No lists or tables in substantial content',
        description: 'Structured elements (lists, tables) are easier for AI to extract and cite.',
        fix: 'Where appropriate, convert enumerations or comparisons into <ul>/<ol> or <table>.',
        url: ctx.url,
      });
    }

    // ─── First paragraph clarity ──────────────────────────────
    if (paragraphs.length > 0) {
      const firstP = paragraphs[0];
      const firstPWords = firstP.split(/\s+/).length;
      if (firstPWords > 80) {
        findings.push({
          id: 'content-long-intro',
          agent: 'content-quality',
          severity: 'low',
          engine: 'ai_search',
          title: 'Opening paragraph is too long',
          description: `First paragraph has ${firstPWords} words. AI engines prefer a concise lead.`,
          fix: 'Make the first paragraph a 1–2 sentence summary that directly answers the page topic.',
          url: ctx.url,
        });
      }
    }

    // ─── Duplicate heading text ───────────────────────────────
    const headingTexts: string[] = [];
    $('h1, h2, h3, h4').each((_, el) => {
      headingTexts.push($(el).text().trim().toLowerCase());
    });
    const headingDupes = headingTexts.filter((h, i) => headingTexts.indexOf(h) !== i);
    if (headingDupes.length > 0) {
      findings.push({
        id: 'content-duplicate-headings',
        agent: 'content-quality',
        severity: 'low',
        engine: 'all',
        title: 'Duplicate heading text',
        description: 'Repeated headings confuse content structure.',
        fix: 'Give each heading unique, descriptive text.',
        url: ctx.url,
        evidence: [...new Set(headingDupes)].slice(0, 3).join(', '),
      });
    }

    // ─── Empty links ──────────────────────────────────────────
    let emptyLinks = 0;
    $('a[href]').each((_, el) => {
      const text = $(el).text().trim();
      const img = $(el).find('img');
      const ariaLabel = $(el).attr('aria-label');
      if (!text && img.length === 0 && !ariaLabel) emptyLinks++;
    });
    if (emptyLinks > 0) {
      findings.push({
        id: 'content-empty-links',
        agent: 'content-quality',
        severity: 'medium',
        engine: 'all',
        title: `${emptyLinks} empty link(s)`,
        description: 'Links with no text or image content are useless for screen readers and crawlers.',
        fix: 'Add descriptive text, an image with alt, or aria-label to each link.',
        url: ctx.url,
      });
    }

    return findings;
  },

  checkSite(pages: PageResult[], _config: AuditConfig): Finding[] {
    const findings: Finding[] = [];

    // Orphan pages (no internal links pointing to them)
    const allInternalHrefs = new Set<string>();
    const allPageUrls = new Set(pages.map((p) => p.url));

    // We can't easily get hrefs from other pages without re-parsing HTML,
    // so this check is a placeholder for the orchestrator to enrich
    const orphanCount = pages.filter((p) => p.meta.internalLinks === 0).length;
    if (orphanCount > 0 && pages.length > 1) {
      findings.push({
        id: 'content-orphan-pages',
        agent: 'content-quality',
        severity: 'medium',
        engine: 'all',
        title: `${orphanCount} page(s) have zero internal links`,
        description: 'Pages with no outgoing internal links are dead ends for crawlers.',
        fix: 'Add internal links from these pages to related content.',
      });
    }

    return findings;
  },
};
