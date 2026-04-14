import * as cheerio from 'cheerio';
import type { CheckAgent, Finding, PageContext, PageResult, AuditConfig } from '../types.js';

/**
 * HTML-only performance heuristics.
 * Not a replacement for Lighthouse — flags obvious problems visible in markup.
 */
export const performanceAgent: CheckAgent = {
  name: 'performance',

  checkPage(ctx: PageContext, _config: AuditConfig): Finding[] {
    const findings: Finding[] = [];
    const $ = cheerio.load(ctx.html);

    // ─── Render-blocking scripts in <head> ────────────────────
    const blockingScripts: string[] = [];
    $('head script[src]').each((_, el) => {
      const async = $(el).attr('async');
      const defer = $(el).attr('defer');
      const type = $(el).attr('type');
      if (async === undefined && defer === undefined && type !== 'module') {
        blockingScripts.push($(el).attr('src') ?? '');
      }
    });
    if (blockingScripts.length > 0) {
      findings.push({
        id: 'perf-blocking-scripts',
        agent: 'performance',
        severity: 'high',
        engine: 'all',
        title: `${blockingScripts.length} render-blocking script(s) in <head>`,
        description: 'Scripts without async/defer block page rendering and hurt LCP.',
        fix: 'Add async or defer to <script> tags, or move them before </body>.',
        url: ctx.url,
        evidence: blockingScripts.slice(0, 3).join(', '),
      });
    }

    // ─── Large inline <style> / <script> blocks ───────────────
    let inlineStyleSize = 0;
    $('style').each((_, el) => {
      inlineStyleSize += ($(el).html() ?? '').length;
    });
    if (inlineStyleSize > 50_000) {
      findings.push({
        id: 'perf-large-inline-css',
        agent: 'performance',
        severity: 'medium',
        engine: 'all',
        title: `Large inline CSS (${Math.round(inlineStyleSize / 1024)}KB)`,
        description: 'Excessive inline styles increase HTML size and block rendering.',
        fix: 'Extract large CSS into external stylesheets that can be cached.',
        url: ctx.url,
      });
    }

    let inlineScriptSize = 0;
    $('script:not([src])').each((_, el) => {
      inlineScriptSize += ($(el).html() ?? '').length;
    });
    if (inlineScriptSize > 100_000) {
      findings.push({
        id: 'perf-large-inline-js',
        agent: 'performance',
        severity: 'medium',
        engine: 'all',
        title: `Large inline JavaScript (${Math.round(inlineScriptSize / 1024)}KB)`,
        description: 'Excessive inline JS increases HTML size and parsing time.',
        fix: 'Move large scripts to external files with defer.',
        url: ctx.url,
      });
    }

    // ─── Images without dimensions (CLS risk) ─────────────────
    let noDimensionImages = 0;
    $('img').each((_, el) => {
      const width = $(el).attr('width');
      const height = $(el).attr('height');
      if (!width || !height) noDimensionImages++;
    });
    if (noDimensionImages > 0) {
      findings.push({
        id: 'perf-img-no-dimensions',
        agent: 'performance',
        severity: 'medium',
        engine: 'all',
        title: `${noDimensionImages} image(s) without width/height`,
        description: 'Images without explicit dimensions cause Cumulative Layout Shift (CLS).',
        fix: 'Add width and height attributes to all <img> tags.',
        url: ctx.url,
      });
    }

    // ─── Images without lazy loading ──────────────────────────
    let noLazyImages = 0;
    $('img').each((i, el) => {
      if (i === 0) return; // first image is often LCP — shouldn't be lazy
      const loading = $(el).attr('loading');
      if (loading !== 'lazy') noLazyImages++;
    });
    if (noLazyImages > 3) {
      findings.push({
        id: 'perf-img-no-lazy',
        agent: 'performance',
        severity: 'low',
        engine: 'all',
        title: `${noLazyImages} below-fold images without lazy loading`,
        description: 'Lazy loading reduces initial page weight.',
        fix: 'Add loading="lazy" to images below the first viewport. Keep the LCP image eager.',
        url: ctx.url,
      });
    }

    // ─── No srcset on images ──────────────────────────────────
    let noSrcsetImages = 0;
    $('img[src]').each((_, el) => {
      if (!$(el).attr('srcset')) noSrcsetImages++;
    });
    if (noSrcsetImages > 2) {
      findings.push({
        id: 'perf-img-no-srcset',
        agent: 'performance',
        severity: 'low',
        engine: 'all',
        title: `${noSrcsetImages} image(s) without srcset`,
        description: 'srcset allows browsers to load appropriately-sized images for each device.',
        fix: 'Add srcset with multiple resolutions for content images.',
        url: ctx.url,
      });
    }

    // ─── Modern image formats ─────────────────────────────────
    let legacyFormatImages = 0;
    $('img[src]').each((_, el) => {
      const src = $(el).attr('src') ?? '';
      if (/\.(jpe?g|png|gif|bmp)(\?|$)/i.test(src)) legacyFormatImages++;
    });
    if (legacyFormatImages > 0) {
      findings.push({
        id: 'perf-img-legacy-format',
        agent: 'performance',
        severity: 'low',
        engine: 'all',
        title: `${legacyFormatImages} image(s) use legacy formats (JPEG/PNG/GIF)`,
        description: 'WebP/AVIF provide 25–50% smaller files with same quality.',
        fix: 'Convert images to WebP or AVIF. Use <picture> with fallback for older browsers.',
        url: ctx.url,
      });
    }

    // ─── Third-party scripts ──────────────────────────────────
    const origin = new URL(ctx.url).origin;
    const thirdPartyScripts: string[] = [];
    $('script[src]').each((_, el) => {
      const src = $(el).attr('src') ?? '';
      try {
        const abs = new URL(src, ctx.url);
        if (abs.origin !== origin) thirdPartyScripts.push(abs.hostname);
      } catch {
        // skip
      }
    });
    if (thirdPartyScripts.length > 5) {
      findings.push({
        id: 'perf-many-third-party',
        agent: 'performance',
        severity: 'medium',
        engine: 'all',
        title: `${thirdPartyScripts.length} third-party scripts`,
        description: 'Each third-party script adds DNS lookups, connections, and execution time.',
        fix: 'Audit third-party scripts. Remove unused ones. Defer non-critical ones.',
        url: ctx.url,
        evidence: [...new Set(thirdPartyScripts)].slice(0, 5).join(', '),
      });
    }

    // ─── Font preload ─────────────────────────────────────────
    const fontPreloads = $('link[rel="preload"][as="font"]').length;
    const fontLinks = $('link[href*=".woff"], link[href*="fonts.googleapis"]').length;
    if (fontLinks > 0 && fontPreloads === 0) {
      findings.push({
        id: 'perf-no-font-preload',
        agent: 'performance',
        severity: 'low',
        engine: 'all',
        title: 'Web fonts loaded without preload',
        description: 'Font preload hint reduces FOIT/FOUT and improves LCP.',
        fix: 'Add <link rel="preload" as="font" crossorigin href="..."> for critical fonts.',
        url: ctx.url,
      });
    }

    // ─── HTML size ────────────────────────────────────────────
    const htmlSizeKb = Math.round(ctx.html.length / 1024);
    if (htmlSizeKb > 200) {
      findings.push({
        id: 'perf-large-html',
        agent: 'performance',
        severity: htmlSizeKb > 500 ? 'high' : 'medium',
        engine: 'all',
        title: `Large HTML document (${htmlSizeKb}KB)`,
        description: 'Large HTML increases download and parse time.',
        fix: 'Reduce inline data, move large scripts/styles to external files, paginate content.',
        url: ctx.url,
      });
    }

    // ─── iframes without dimensions ───────────────────────────
    let noDimIframes = 0;
    $('iframe').each((_, el) => {
      if (!$(el).attr('width') || !$(el).attr('height')) noDimIframes++;
    });
    if (noDimIframes > 0) {
      findings.push({
        id: 'perf-iframe-no-dimensions',
        agent: 'performance',
        severity: 'medium',
        engine: 'all',
        title: `${noDimIframes} iframe(s) without dimensions`,
        description: 'Iframes without dimensions cause CLS.',
        fix: 'Add width and height attributes (or CSS aspect-ratio) to all iframes.',
        url: ctx.url,
      });
    }

    return findings;
  },

  checkSite(_pages: PageResult[], _config: AuditConfig): Finding[] {
    return [];
  },
};
