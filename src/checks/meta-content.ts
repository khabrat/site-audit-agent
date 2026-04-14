import * as cheerio from 'cheerio';
import type { CheckAgent, Finding, PageContext, PageResult, AuditConfig } from '../types.js';

export const metaContentAgent: CheckAgent = {
  name: 'meta-content',

  checkPage(ctx: PageContext, _config: AuditConfig): Finding[] {
    const findings: Finding[] = [];
    const $ = cheerio.load(ctx.html);

    // ─── Title ────────────────────────────────────────────────
    const title = $('title').first().text().trim();
    if (!title) {
      findings.push({
        id: 'meta-title-missing',
        agent: 'meta-content',
        severity: 'critical',
        engine: 'all',
        title: 'Missing <title> tag',
        description: 'Every page must have a unique, descriptive title.',
        fix: 'Add a <title> tag inside <head> with a concise page title (50–60 characters).',
        url: ctx.url,
      });
    } else {
      if (title.length < 20) {
        findings.push({
          id: 'meta-title-short',
          agent: 'meta-content',
          severity: 'medium',
          engine: 'all',
          title: 'Title too short',
          description: `Title is ${title.length} characters. Aim for 50–60.`,
          fix: 'Expand the title to be more descriptive (50–60 characters).',
          url: ctx.url,
          evidence: title,
        });
      }
      if (title.length > 70) {
        findings.push({
          id: 'meta-title-long',
          agent: 'meta-content',
          severity: 'low',
          engine: 'all',
          title: 'Title may be truncated in SERP',
          description: `Title is ${title.length} characters. Google typically displays ~60.`,
          fix: 'Shorten the title to 60 characters or move key info to the front.',
          url: ctx.url,
          evidence: title,
        });
      }
    }

    // ─── Meta description ─────────────────────────────────────
    const desc = $('meta[name="description"]').attr('content')?.trim() ?? '';
    if (!desc) {
      findings.push({
        id: 'meta-desc-missing',
        agent: 'meta-content',
        severity: 'high',
        engine: 'all',
        title: 'Missing meta description',
        description: 'Meta description helps CTR in search results and provides context for AI.',
        fix: 'Add <meta name="description" content="..."> with a compelling 120–160 character summary.',
        url: ctx.url,
      });
    } else {
      if (desc.length < 70) {
        findings.push({
          id: 'meta-desc-short',
          agent: 'meta-content',
          severity: 'low',
          engine: 'all',
          title: 'Meta description is short',
          description: `Description is ${desc.length} characters. Aim for 120–160.`,
          fix: 'Expand description to provide a fuller summary (120–160 characters).',
          url: ctx.url,
          evidence: desc,
        });
      }
      if (desc.length > 170) {
        findings.push({
          id: 'meta-desc-long',
          agent: 'meta-content',
          severity: 'low',
          engine: 'all',
          title: 'Meta description may be truncated',
          description: `Description is ${desc.length} characters (target 120–160).`,
          fix: 'Shorten description to ~155 characters. Put key info first.',
          url: ctx.url,
          evidence: desc.slice(0, 80) + '…',
        });
      }
    }

    // ─── H1 ───────────────────────────────────────────────────
    const h1s = $('h1');
    if (h1s.length === 0) {
      findings.push({
        id: 'meta-h1-missing',
        agent: 'meta-content',
        severity: 'high',
        engine: 'all',
        title: 'Missing H1 heading',
        description: 'Every page should have exactly one H1 describing its main topic.',
        fix: 'Add a single <h1> tag with the primary topic of the page.',
        url: ctx.url,
      });
    } else if (h1s.length > 1) {
      findings.push({
        id: 'meta-h1-multiple',
        agent: 'meta-content',
        severity: 'medium',
        engine: 'all',
        title: `Multiple H1 tags (${h1s.length})`,
        description: 'While not fatal, multiple H1s dilute semantic clarity.',
        fix: 'Keep one H1 per page. Demote others to H2.',
        url: ctx.url,
        evidence: h1s.map((_, el) => $(el).text().trim()).get().join(' | '),
      });
    }

    // H1 vs title coherence
    if (h1s.length === 1 && title) {
      const h1Text = h1s.first().text().trim().toLowerCase();
      const titleLower = title.toLowerCase();
      const overlap = h1Text.split(/\s+/).filter((w) => titleLower.includes(w)).length;
      const totalWords = h1Text.split(/\s+/).length;
      if (totalWords > 2 && overlap / totalWords < 0.3) {
        findings.push({
          id: 'meta-h1-title-mismatch',
          agent: 'meta-content',
          severity: 'medium',
          engine: 'all',
          title: 'H1 and title have low word overlap',
          description: 'H1 and <title> should share the main topic keyword for consistency.',
          fix: 'Align H1 and title around the same primary keyword/topic.',
          url: ctx.url,
          evidence: `Title: "${title}" | H1: "${h1s.first().text().trim()}"`,
        });
      }
    }

    // ─── Heading hierarchy ────────────────────────────────────
    const headingLevels: number[] = [];
    $('h1, h2, h3, h4, h5, h6').each((_, el) => {
      headingLevels.push(parseInt(el.tagName.replace('h', ''), 10));
    });
    for (let i = 1; i < headingLevels.length; i++) {
      if (headingLevels[i] - headingLevels[i - 1] > 1) {
        findings.push({
          id: 'meta-heading-skip',
          agent: 'meta-content',
          severity: 'low',
          engine: 'all',
          title: `Heading level skipped (H${headingLevels[i - 1]} → H${headingLevels[i]})`,
          description: 'Heading hierarchy should not skip levels for accessibility and SEO.',
          fix: `Insert an H${headingLevels[i - 1] + 1} between these headings or adjust levels.`,
          url: ctx.url,
        });
        break; // report once per page
      }
    }

    // ─── Open Graph ───────────────────────────────────────────
    const ogTitle = $('meta[property="og:title"]').attr('content');
    const ogDesc = $('meta[property="og:description"]').attr('content');
    const ogImage = $('meta[property="og:image"]').attr('content');
    if (!ogTitle || !ogDesc || !ogImage) {
      const missing = [!ogTitle && 'og:title', !ogDesc && 'og:description', !ogImage && 'og:image']
        .filter(Boolean)
        .join(', ');
      findings.push({
        id: 'meta-og-incomplete',
        agent: 'meta-content',
        severity: 'medium',
        engine: 'all',
        title: 'Incomplete Open Graph tags',
        description: `Missing: ${missing}. Social sharing will use fallback or blank values.`,
        fix: `Add the missing OG tags: ${missing}.`,
        url: ctx.url,
      });
    }

    // ─── Favicon ──────────────────────────────────────────────
    const favicon = $('link[rel="icon"], link[rel="shortcut icon"]');
    if (favicon.length === 0) {
      findings.push({
        id: 'meta-favicon-missing',
        agent: 'meta-content',
        severity: 'low',
        engine: 'all',
        title: 'No favicon declared',
        description: 'A missing favicon shows a broken icon in browser tabs and bookmarks.',
        fix: 'Add <link rel="icon" href="/favicon.ico"> or a modern SVG favicon.',
        url: ctx.url,
      });
    }

    return findings;
  },

  checkSite(pages: PageResult[], _config: AuditConfig): Finding[] {
    const findings: Finding[] = [];

    // Duplicate titles
    const titleMap = new Map<string, string[]>();
    for (const page of pages) {
      if (page.meta.title) {
        const key = page.meta.title.toLowerCase();
        if (!titleMap.has(key)) titleMap.set(key, []);
        titleMap.get(key)!.push(page.url);
      }
    }
    for (const [title, urls] of titleMap) {
      if (urls.length > 1) {
        findings.push({
          id: 'meta-duplicate-title',
          agent: 'meta-content',
          severity: 'high',
          engine: 'all',
          title: 'Duplicate page titles',
          description: `${urls.length} pages share title "${title}".`,
          fix: 'Give each page a unique, descriptive title.',
          evidence: urls.join(', '),
        });
      }
    }

    // Duplicate descriptions
    const descMap = new Map<string, string[]>();
    for (const page of pages) {
      if (page.meta.description) {
        const key = page.meta.description.toLowerCase();
        if (!descMap.has(key)) descMap.set(key, []);
        descMap.get(key)!.push(page.url);
      }
    }
    for (const [desc, urls] of descMap) {
      if (urls.length > 1) {
        findings.push({
          id: 'meta-duplicate-desc',
          agent: 'meta-content',
          severity: 'medium',
          engine: 'all',
          title: 'Duplicate meta descriptions',
          description: `${urls.length} pages share the same description.`,
          fix: 'Write unique descriptions for each page.',
          evidence: `"${desc.slice(0, 60)}…" on ${urls.join(', ')}`,
        });
      }
    }

    return findings;
  },
};
