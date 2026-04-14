import * as cheerio from 'cheerio';
import type { PageMeta } from './types.js';

/**
 * Extract structured metadata from raw HTML.
 * This runs once per page and the result is shared across agents.
 */
export function extractMeta(html: string, pageUrl: string): PageMeta {
  const $ = cheerio.load(html);
  const origin = new URL(pageUrl).origin;

  const title = $('title').first().text().trim();
  const description = $('meta[name="description"]').attr('content')?.trim() ?? '';
  const canonical = $('link[rel="canonical"]').attr('href') ?? null;
  const h1: string[] = [];
  $('h1').each((_, el) => { h1.push($(el).text().trim()); });

  let internalLinks = 0;
  let externalLinks = 0;
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href) return;
    try {
      const abs = new URL(href, pageUrl);
      if (abs.origin === origin) internalLinks++;
      else externalLinks++;
    } catch {
      internalLinks++;
    }
  });

  let images = 0;
  let imagesWithoutAlt = 0;
  $('img').each((_, el) => {
    images++;
    const alt = $(el).attr('alt');
    if (!alt || alt.trim().length === 0) imagesWithoutAlt++;
  });

  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
  const wordCount = bodyText.split(/\s+/).filter(Boolean).length;

  return {
    title,
    description,
    canonical,
    h1,
    ogTitle: $('meta[property="og:title"]').attr('content') ?? null,
    ogDescription: $('meta[property="og:description"]').attr('content') ?? null,
    ogImage: $('meta[property="og:image"]').attr('content') ?? null,
    lang: $('html').attr('lang') ?? null,
    charset: ($('meta[charset]').attr('charset') ?? $('meta[http-equiv="Content-Type"]').attr('content') ?? null),
    viewport: $('meta[name="viewport"]').attr('content') ?? null,
    robots: $('meta[name="robots"]').attr('content') ?? null,
    wordCount,
    internalLinks,
    externalLinks,
    images,
    imagesWithoutAlt,
  };
}
