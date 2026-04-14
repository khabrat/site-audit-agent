import chalk from 'chalk';
import type {
  AuditConfig,
  AuditResult,
  PageResult,
  Finding,
  SiteResult,
  Severity,
  Category,
  Engine,
} from './types.js';
import { fetchPage, fetchRobotsTxt, fetchSitemapXml, crawl } from './fetch.js';
import { extractMeta } from './parse.js';
import { getEnabledAgents } from './checks/index.js';

export async function runAudit(config: AuditConfig): Promise<AuditResult> {
  const startTime = Date.now();
  console.log(chalk.bold('\n🔍 Site Audit Agent — starting audit\n'));

  // ─── 1. Resolve source URL ─────────────────────────────────
  let baseUrl: string;
  if (config.source.type === 'url') {
    if (!config.source.url) throw new Error('source.url is required when type is "url"');
    baseUrl = config.source.url;
  } else {
    const port = config.source.localServePort ?? 3000;
    baseUrl = `http://localhost:${port}`;
    console.log(chalk.yellow(`Local mode: expecting dev server at ${baseUrl}`));
  }

  // ─── 2. Fetch robots.txt and sitemap ───────────────────────
  console.log(chalk.gray('Checking robots.txt and sitemap...'));
  const [robots, sitemapXml] = await Promise.all([
    fetchRobotsTxt(baseUrl),
    fetchSitemapXml(baseUrl),
  ]);

  const siteFindings: Finding[] = [];

  if (!robots) {
    siteFindings.push({
      id: 'tech-no-robots',
      agent: 'technical-seo',
      severity: 'high',
      engine: 'all',
      title: 'robots.txt not found',
      description: 'robots.txt helps search engines understand crawl rules.',
      fix: 'Create a /robots.txt file with appropriate Allow/Disallow rules and Sitemap reference.',
    });
  }

  if (!sitemapXml) {
    siteFindings.push({
      id: 'tech-no-sitemap',
      agent: 'technical-seo',
      severity: 'high',
      engine: 'all',
      title: 'sitemap.xml not found',
      description: 'A sitemap helps search engines discover and index pages efficiently.',
      fix: 'Generate a sitemap.xml listing all indexable pages and reference it in robots.txt.',
    });
  }

  // ─── 3. Crawl pages ────────────────────────────────────────
  console.log(chalk.gray(`Crawling (max ${config.crawl.maxPages} pages, depth ${config.crawl.maxDepth})...`));
  const rawPages = await crawl(baseUrl, config, robots);
  console.log(chalk.green(`  ✓ Fetched ${rawPages.length} page(s)`));

  if (rawPages.length === 0) {
    throw new Error(`No pages could be fetched from ${baseUrl}. Check if the site is accessible.`);
  }

  // ─── 4. Run check agents on each page ──────────────────────
  const agents = getEnabledAgents(config.checks);
  console.log(chalk.gray(`Running ${agents.length} check agents...`));

  const pageResults: PageResult[] = [];

  for (const raw of rawPages) {
    const meta = extractMeta(raw.html, raw.url);
    const pageFindings: Finding[] = [];

    for (const agent of agents) {
      try {
        const findings = agent.checkPage(raw, config);
        pageFindings.push(...findings);
      } catch (err) {
        console.error(chalk.red(`  Agent ${agent.name} failed on ${raw.url}: ${err}`));
      }
    }

    pageResults.push({
      url: raw.url,
      statusCode: raw.statusCode,
      meta,
      findings: pageFindings,
    });

    const critCount = pageFindings.filter((f) => f.severity === 'critical').length;
    const highCount = pageFindings.filter((f) => f.severity === 'high').length;
    const totalCount = pageFindings.length;
    const status =
      critCount > 0
        ? chalk.red(`${totalCount} issues (${critCount} critical)`)
        : highCount > 0
          ? chalk.yellow(`${totalCount} issues (${highCount} high)`)
          : chalk.green(`${totalCount} issues`);
    console.log(`  ${chalk.cyan(raw.url)} — ${status}`);
  }

  // ─── 5. Run site-level checks ──────────────────────────────
  console.log(chalk.gray('Running site-level checks...'));
  for (const agent of agents) {
    try {
      const findings = agent.checkSite(pageResults, config);
      siteFindings.push(...findings);
    } catch (err) {
      console.error(chalk.red(`  Agent ${agent.name} site check failed: ${err}`));
    }
  }

  // ─── 6. Compute statistics ─────────────────────────────────
  const allFindings = [
    ...pageResults.flatMap((p) => p.findings),
    ...siteFindings,
  ];

  const bySeverity = countBy<Severity>(allFindings, (f) => f.severity);
  const byCategory = countBy<Category>(allFindings, (f) => f.agent);
  const byEngine = countBy<Engine>(allFindings, (f) => f.engine);

  const site: SiteResult = {
    findings: siteFindings,
    stats: {
      pagesAnalyzed: pageResults.length,
      totalFindings: allFindings.length,
      bySeverity: bySeverity as Record<Severity, number>,
      byCategory: byCategory as Record<Category, number>,
      byEngine: byEngine as Record<Engine, number>,
    },
  };

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(chalk.bold(`\n✅ Audit complete in ${elapsed}s — ${allFindings.length} findings across ${pageResults.length} page(s)\n`));

  return {
    timestamp: new Date().toISOString(),
    config,
    pages: pageResults,
    site,
  };
}

function countBy<K extends string>(items: Finding[], key: (f: Finding) => string): Record<K, number> {
  const result: Record<string, number> = {};
  for (const item of items) {
    const k = key(item);
    result[k] = (result[k] ?? 0) + 1;
  }
  return result as Record<K, number>;
}
