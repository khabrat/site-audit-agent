import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import type { AuditConfig } from './types.js';

const DEFAULTS: AuditConfig = {
  source: { type: 'url' },
  crawl: {
    maxPages: 50,
    maxDepth: 3,
    respectRobots: true,
    excludePatterns: ['/admin/*', '/api/*', '/wp-json/*'],
    includePatterns: [],
  },
  site: {
    type: 'landing',
    locale: 'en',
    brand: '',
  },
  checks: {
    technicalSeo: true,
    metaContent: true,
    layoutSemantics: true,
    structuredData: true,
    contentQuality: true,
    geoAi: true,
    performance: true,
    trustLegal: true,
  },
  output: {
    dir: './audit-output',
    formats: ['json', 'markdown'],
  },
};

export function loadConfig(configPath?: string, overrides?: Partial<AuditConfig>): AuditConfig {
  let fileConfig: Partial<AuditConfig> = {};

  if (configPath) {
    const abs = path.resolve(configPath);
    if (fs.existsSync(abs)) {
      const raw = fs.readFileSync(abs, 'utf-8');
      fileConfig = (yaml.load(raw) as Partial<AuditConfig>) ?? {};
    }
  } else {
    for (const name of ['audit.config.yaml', 'audit.config.yml']) {
      if (fs.existsSync(name)) {
        const raw = fs.readFileSync(name, 'utf-8');
        fileConfig = (yaml.load(raw) as Partial<AuditConfig>) ?? {};
        break;
      }
    }
  }

  return deepMerge(
    DEFAULTS as unknown as Record<string, unknown>,
    fileConfig as unknown as Record<string, unknown>,
    (overrides ?? {}) as unknown as Record<string, unknown>,
  ) as unknown as AuditConfig;
}

function deepMerge(...sources: Record<string, unknown>[]): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const source of sources) {
    for (const key of Object.keys(source)) {
      const val = source[key];
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        result[key] = deepMerge(
          (result[key] as Record<string, unknown>) ?? {},
          val as Record<string, unknown>,
        );
      } else if (val !== undefined) {
        result[key] = val;
      }
    }
  }
  return result;
}
