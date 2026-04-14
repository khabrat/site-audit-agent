// ─── Severity & Category ────────────────────────────────────────────

export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export type Category =
  | 'technical-seo'
  | 'meta-content'
  | 'layout-semantics'
  | 'structured-data'
  | 'content-quality'
  | 'geo-ai'
  | 'performance'
  | 'trust-legal';

export type Engine = 'google' | 'yandex' | 'ai_search' | 'all';

// ─── Finding ────────────────────────────────────────────────────────

export interface Finding {
  id: string;
  agent: Category;
  severity: Severity;
  engine: Engine;
  title: string;
  description: string;
  fix: string;
  url?: string;
  selector?: string;
  evidence?: string;
}

// ─── Page-level context passed to each check agent ──────────────────

export interface PageContext {
  url: string;
  statusCode: number;
  headers: Record<string, string>;
  html: string;
  responseTimeMs: number;
  redirectChain: string[];
}

// ─── Page snapshot (metadata extracted from HTML) ───────────────────

export interface PageMeta {
  title: string;
  description: string;
  canonical: string | null;
  h1: string[];
  ogTitle: string | null;
  ogDescription: string | null;
  ogImage: string | null;
  lang: string | null;
  charset: string | null;
  viewport: string | null;
  robots: string | null;
  wordCount: number;
  internalLinks: number;
  externalLinks: number;
  images: number;
  imagesWithoutAlt: number;
}

// ─── Page result ────────────────────────────────────────────────────

export interface PageResult {
  url: string;
  statusCode: number;
  meta: PageMeta;
  findings: Finding[];
}

// ─── Site-level result ──────────────────────────────────────────────

export interface SiteResult {
  findings: Finding[];
  stats: {
    pagesAnalyzed: number;
    totalFindings: number;
    bySeverity: Record<Severity, number>;
    byCategory: Record<Category, number>;
    byEngine: Record<Engine, number>;
  };
}

// ─── Full audit output ──────────────────────────────────────────────

export interface AuditResult {
  timestamp: string;
  config: AuditConfig;
  pages: PageResult[];
  site: SiteResult;
}

// ─── Config ─────────────────────────────────────────────────────────

export type SiteType = 'landing' | 'blog' | 'saas' | 'docs' | 'ecommerce' | 'corporate';

export interface AuditConfig {
  source: {
    type: 'url' | 'local';
    url?: string;
    localPath?: string;
    localServePort?: number;
  };
  crawl: {
    maxPages: number;
    maxDepth: number;
    respectRobots: boolean;
    excludePatterns: string[];
    includePatterns: string[];
  };
  site: {
    type: SiteType;
    locale: string;
    brand: string;
  };
  checks: {
    technicalSeo: boolean;
    metaContent: boolean;
    layoutSemantics: boolean;
    structuredData: boolean;
    contentQuality: boolean;
    geoAi: boolean;
    performance: boolean;
    trustLegal: boolean;
  };
  output: {
    dir: string;
    formats: ('json' | 'markdown')[];
  };
}

// ─── Check agent interface ──────────────────────────────────────────

export interface CheckAgent {
  name: Category;
  /** Run page-level checks. */
  checkPage(ctx: PageContext, config: AuditConfig): Finding[];
  /** Run site-level checks (across all pages). */
  checkSite(pages: PageResult[], config: AuditConfig): Finding[];
}
