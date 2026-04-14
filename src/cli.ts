#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { loadConfig } from './config.js';
import { runAudit } from './orchestrator.js';
import { writeJsonReport } from './report/json-report.js';
import { writeMarkdownReport } from './report/md-report.js';
import type { AuditConfig, SiteType } from './types.js';

const program = new Command();

program
  .name('site-audit')
  .description('Universal site audit agent — SEO, content, layout, AI/GEO readiness')
  .version('1.0.0');

program
  .command('run')
  .description('Run a full site audit')
  .option('--url <url>', 'Target URL to audit')
  .option('--local <path>', 'Path to local project (expects a running dev server)')
  .option('--port <port>', 'Port of local dev server (default: 3000)', '3000')
  .option('--config <path>', 'Path to audit config YAML file')
  .option('--max-pages <n>', 'Maximum pages to crawl', '50')
  .option('--max-depth <n>', 'Maximum crawl depth', '3')
  .option('--site-type <type>', 'Site type: landing, blog, saas, docs, ecommerce, corporate', 'landing')
  .option('--locale <locale>', 'Site locale (e.g., en, ru)', 'en')
  .option('--output <dir>', 'Output directory', './audit-output')
  .option('--json-only', 'Output only JSON (no Markdown)')
  .action(async (opts) => {
    try {
      const overrides: Partial<AuditConfig> = {};

      if (opts.url) {
        overrides.source = { type: 'url', url: opts.url };
      } else if (opts.local) {
        overrides.source = {
          type: 'local',
          localPath: opts.local,
          localServePort: parseInt(opts.port, 10),
        };
      }

      overrides.crawl = {
        maxPages: parseInt(opts.maxPages, 10),
        maxDepth: parseInt(opts.maxDepth, 10),
        respectRobots: true,
        excludePatterns: ['/admin/*', '/api/*', '/wp-json/*'],
        includePatterns: [],
      };

      overrides.site = {
        type: opts.siteType as SiteType,
        locale: opts.locale,
        brand: '',
      };

      overrides.output = {
        dir: opts.output,
        formats: opts.jsonOnly ? ['json'] : ['json', 'markdown'],
      };

      const config = loadConfig(opts.config, overrides);

      if (!config.source.url && config.source.type === 'url') {
        console.error(chalk.red('Error: --url is required. Use --url https://example.com'));
        process.exit(1);
      }

      const result = await runAudit(config);

      // Write reports
      if (config.output.formats.includes('json')) {
        writeJsonReport(result, config.output.dir);
        console.log(chalk.green(`  JSON reports → ${config.output.dir}/audit.*.json`));
      }

      if (config.output.formats.includes('markdown')) {
        const mdPath = writeMarkdownReport(result, config.output.dir);
        console.log(chalk.green(`  Markdown report → ${mdPath}`));
      }

      // Print quick summary
      const stats = result.site.stats;
      console.log('');
      console.log(chalk.bold('Summary:'));
      console.log(`  Pages: ${stats.pagesAnalyzed}`);
      console.log(`  Total findings: ${stats.totalFindings}`);
      if (stats.bySeverity.critical) console.log(chalk.red(`  Critical: ${stats.bySeverity.critical}`));
      if (stats.bySeverity.high) console.log(chalk.yellow(`  High: ${stats.bySeverity.high}`));
      if (stats.bySeverity.medium) console.log(chalk.blue(`  Medium: ${stats.bySeverity.medium}`));
      if (stats.bySeverity.low) console.log(chalk.gray(`  Low: ${stats.bySeverity.low}`));
      console.log('');
      console.log(chalk.bold('Next steps:'));
      console.log(`  1. Review ${config.output.dir}/audit.report.md for the full report`);
      console.log(`  2. Use ${config.output.dir}/audit.workplan.json as input for fix agents`);
      console.log(`  3. Fix critical and high issues first`);
    } catch (err) {
      console.error(chalk.red(`\nAudit failed: ${err instanceof Error ? err.message : err}`));
      process.exit(1);
    }
  });

program.parse();
