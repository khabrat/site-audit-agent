import axios, { type AxiosResponse } from 'axios';
import * as cheerio from 'cheerio';
import robotsParser from 'robots-parser';
import type { AuditConfig, PageContext } from './types.js';

const UA =
  'SiteAuditAgent/1.0 (+https://github.com/anthropic/site-audit-agent)';

export async function fetchPage(url: string): Promise<PageContext> {
  const redirectChain: string[] = [];
  const start = Date.now();

  const resp: AxiosResponse<string> = await axios.get(url, {
    headers: { 'User-Agent': UA },
    maxRedirects: 10,
    timeout: 30_000,
    responseType: 'text',
    validateStatus: () => true,
  });

  const elapsed = Date.now() - start;
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(resp.headers)) {
    if (typeof v === 'string') headers[k] = v;
  }

  // Detect final URL after redirects
  const finalUrl: string = (resp.request as Record<string, unknown>)?.res
    ? ((resp.request as Record<string, unknown>).res as Record<string, unknown>)?.responseUrl as string ?? url
    : url;

  return {
    url: finalUrl,
    statusCode: resp.status,
    headers,
    html: typeof resp.data === 'string' ? resp.data : '',
    responseTimeMs: elapsed,
    redirectChain,
  };
}

export async function fetchRobotsTxt(
  baseUrl: string,
): Promise<{ isAllowed(url: string, ua?: string): boolean } | null> {
  try {
    const robotsUrl = new URL('/robots.txt', baseUrl).href;
    const resp = await axios.get(robotsUrl, {
      headers: { 'User-Agent': UA },
      timeout: 10_000,
      validateStatus: () => true,
    });
    if (resp.status === 200 && typeof resp.data === 'string') {
      return (robotsParser as unknown as (url: string, content: string) => { isAllowed(url: string, ua?: string): boolean })(robotsUrl, resp.data);
    }
  } catch {
    // robots.txt unreachable
  }
  return null;
}

export async function fetchSitemapXml(baseUrl: string): Promise<string | null> {
  for (const path of ['/sitemap.xml', '/sitemap_index.xml']) {
    try {
      const resp = await axios.get(new URL(path, baseUrl).href, {
        headers: { 'User-Agent': UA },
        timeout: 10_000,
        validateStatus: () => true,
      });
      if (resp.status === 200 && typeof resp.data === 'string') {
        return resp.data;
      }
    } catch {
      // skip
    }
  }
  return null;
}

// ─── Simple internal-link crawler ───────────────────────────────────

export async function crawl(
  startUrl: string,
  config: AuditConfig,
  robots: { isAllowed(url: string, ua?: string): boolean } | null,
): Promise<PageContext[]> {
  const origin = new URL(startUrl).origin;
  const visited = new Set<string>();
  const queue: { url: string; depth: number }[] = [{ url: startUrl, depth: 0 }];
  const results: PageContext[] = [];

  while (queue.length > 0 && results.length < config.crawl.maxPages) {
    const item = queue.shift()!;
    const normalized = normalizeUrl(item.url);

    if (visited.has(normalized)) continue;
    if (config.crawl.respectRobots && robots && !robots.isAllowed(normalized, UA)) continue;
    if (isExcluded(normalized, config.crawl.excludePatterns)) continue;

    visited.add(normalized);

    try {
      const page = await fetchPage(normalized);
      results.push(page);

      if (item.depth < config.crawl.maxDepth) {
        const $ = cheerio.load(page.html);
        $('a[href]').each((_, el) => {
          const href = $(el).attr('href');
          if (!href) return;
          try {
            const abs = new URL(href, normalized).href;
            if (abs.startsWith(origin) && !visited.has(normalizeUrl(abs))) {
              queue.push({ url: abs, depth: item.depth + 1 });
            }
          } catch {
            // skip malformed URLs
          }
        });
      }
    } catch (err) {
      console.error(`  Failed to fetch ${normalized}: ${err instanceof Error ? err.message : err}`);
    }
  }

  return results;
}

function normalizeUrl(raw: string): string {
  const u = new URL(raw);
  u.hash = '';
  u.searchParams.sort();
  let p = u.pathname;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  u.pathname = p;
  return u.href;
}

function isExcluded(url: string, patterns: string[]): boolean {
  const { pathname } = new URL(url);
  return patterns.some((p) => {
    const regex = new RegExp('^' + p.replace(/\*/g, '.*') + '$');
    return regex.test(pathname);
  });
}
