import * as cheerio from 'cheerio';
import type { CheckAgent, Finding, PageContext, PageResult, AuditConfig } from '../types.js';

export const technicalSeoAgent: CheckAgent = {
  name: 'technical-seo',

  checkPage(ctx: PageContext, _config: AuditConfig): Finding[] {
    const findings: Finding[] = [];
    const $ = cheerio.load(ctx.html);

    // HTTP status
    if (ctx.statusCode >= 400) {
      findings.push({
        id: 'tech-http-error',
        agent: 'technical-seo',
        severity: 'critical',
        engine: 'all',
        title: `HTTP ${ctx.statusCode} error`,
        description: `Page returned status ${ctx.statusCode}.`,
        fix: 'Fix the server response so the page returns 200 for valid content or proper redirect.',
        url: ctx.url,
        evidence: `Status: ${ctx.statusCode}`,
      });
    }

    // Redirect chain
    if (ctx.redirectChain.length > 1) {
      findings.push({
        id: 'tech-redirect-chain',
        agent: 'technical-seo',
        severity: 'medium',
        engine: 'all',
        title: 'Redirect chain detected',
        description: `Page has ${ctx.redirectChain.length} redirects before reaching final URL.`,
        fix: 'Reduce to a single redirect from origin to final destination.',
        url: ctx.url,
        evidence: ctx.redirectChain.join(' → '),
      });
    }

    // HTTPS
    if (!ctx.url.startsWith('https://')) {
      findings.push({
        id: 'tech-no-https',
        agent: 'technical-seo',
        severity: 'critical',
        engine: 'all',
        title: 'Page not served over HTTPS',
        description: 'HTTPS is a ranking signal and required for user trust.',
        fix: 'Configure TLS/SSL and redirect HTTP to HTTPS.',
        url: ctx.url,
      });
    }

    // Canonical
    const canonical = $('link[rel="canonical"]').attr('href');
    if (!canonical) {
      findings.push({
        id: 'tech-no-canonical',
        agent: 'technical-seo',
        severity: 'high',
        engine: 'all',
        title: 'Missing canonical tag',
        description: 'Without a canonical, search engines may index duplicate versions of this page.',
        fix: 'Add <link rel="canonical" href="..."> pointing to the preferred URL.',
        url: ctx.url,
      });
    } else {
      try {
        const canonicalUrl = new URL(canonical, ctx.url).href;
        const pageNorm = ctx.url.replace(/\/$/, '');
        const canNorm = canonicalUrl.replace(/\/$/, '');
        if (canNorm !== pageNorm) {
          findings.push({
            id: 'tech-canonical-mismatch',
            agent: 'technical-seo',
            severity: 'medium',
            engine: 'all',
            title: 'Canonical points to a different URL',
            description: `Canonical is "${canonical}" but current page is "${ctx.url}".`,
            fix: 'Verify the canonical is intentional. If this page should be indexed, point canonical to itself.',
            url: ctx.url,
            evidence: `canonical="${canonical}"`,
          });
        }
      } catch {
        findings.push({
          id: 'tech-canonical-invalid',
          agent: 'technical-seo',
          severity: 'high',
          engine: 'all',
          title: 'Invalid canonical URL',
          description: `Canonical value "${canonical}" is not a valid URL.`,
          fix: 'Fix the canonical href to be a valid absolute URL.',
          url: ctx.url,
          evidence: `canonical="${canonical}"`,
        });
      }
    }

    // Meta robots noindex
    const metaRobots = $('meta[name="robots"]').attr('content')?.toLowerCase() ?? '';
    if (metaRobots.includes('noindex')) {
      findings.push({
        id: 'tech-noindex',
        agent: 'technical-seo',
        severity: 'high',
        engine: 'all',
        title: 'Page is set to noindex',
        description: 'This page will not appear in search results.',
        fix: 'Remove noindex if this page should be indexed.',
        url: ctx.url,
        evidence: `<meta name="robots" content="${metaRobots}">`,
      });
    }

    // X-Robots-Tag header
    const xRobots = ctx.headers['x-robots-tag']?.toLowerCase() ?? '';
    if (xRobots.includes('noindex')) {
      findings.push({
        id: 'tech-x-robots-noindex',
        agent: 'technical-seo',
        severity: 'high',
        engine: 'all',
        title: 'X-Robots-Tag header contains noindex',
        description: 'Server-level noindex prevents indexing even without meta tag.',
        fix: 'Remove noindex from the X-Robots-Tag header if this page should be indexed.',
        url: ctx.url,
        evidence: `X-Robots-Tag: ${ctx.headers['x-robots-tag']}`,
      });
    }

    // Response time
    if (ctx.responseTimeMs > 3000) {
      findings.push({
        id: 'tech-slow-response',
        agent: 'technical-seo',
        severity: ctx.responseTimeMs > 5000 ? 'high' : 'medium',
        engine: 'all',
        title: 'Slow server response',
        description: `Server responded in ${ctx.responseTimeMs}ms (target < 800ms).`,
        fix: 'Optimize server-side rendering, caching, or hosting infrastructure.',
        url: ctx.url,
        evidence: `${ctx.responseTimeMs}ms`,
      });
    }

    // Hreflang without x-default
    const hreflangs = $('link[rel="alternate"][hreflang]');
    if (hreflangs.length > 0) {
      const langs = hreflangs.map((_, el) => $(el).attr('hreflang')).get();
      if (!langs.includes('x-default')) {
        findings.push({
          id: 'tech-hreflang-no-default',
          agent: 'technical-seo',
          severity: 'medium',
          engine: 'google',
          title: 'Hreflang missing x-default',
          description: 'Multiple hreflang tags present but no x-default fallback.',
          fix: 'Add <link rel="alternate" hreflang="x-default" href="..."> pointing to the primary/fallback version.',
          url: ctx.url,
        });
      }
    }

    return findings;
  },

  checkSite(pages: PageResult[], _config: AuditConfig): Finding[] {
    const findings: Finding[] = [];

    // Duplicate canonicals across pages
    const canonicalMap = new Map<string, string[]>();
    for (const page of pages) {
      if (page.meta.canonical) {
        const key = page.meta.canonical;
        if (!canonicalMap.has(key)) canonicalMap.set(key, []);
        canonicalMap.get(key)!.push(page.url);
      }
    }
    for (const [canonical, urls] of canonicalMap) {
      if (urls.length > 1) {
        findings.push({
          id: 'tech-duplicate-canonical',
          agent: 'technical-seo',
          severity: 'high',
          engine: 'all',
          title: 'Multiple pages share the same canonical',
          description: `${urls.length} pages point canonical to "${canonical}".`,
          fix: 'Each indexable page should have a unique canonical pointing to itself.',
          evidence: urls.join(', '),
        });
      }
    }

    // Pages returning errors
    const errorPages = pages.filter((p) => p.statusCode >= 400);
    if (errorPages.length > 0) {
      findings.push({
        id: 'tech-site-error-pages',
        agent: 'technical-seo',
        severity: 'high',
        engine: 'all',
        title: `${errorPages.length} pages return HTTP errors`,
        description: 'Internal links leading to error pages waste crawl budget and hurt UX.',
        fix: 'Fix or remove links to error pages.',
        evidence: errorPages.map((p) => `${p.url} (${p.statusCode})`).join(', '),
      });
    }

    return findings;
  },
};
