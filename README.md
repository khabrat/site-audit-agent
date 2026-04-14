# site-audit-agent

Universal site audit orchestrator for 2026: technical SEO, content quality, layout semantics, structured data, AI/GEO search readiness, performance, and trust signals.

## What it does

Crawls a live site (or connects to a local dev server), runs **8 specialized check agents** on every page, and produces a **prioritized work plan** you can feed to separate fix agents.

### Check Agents

| Agent | What it checks |
| --- | --- |
| **technical-seo** | HTTPS, canonical, robots, sitemap, redirects, status codes, hreflang |
| **meta-content** | title, description, H1, heading hierarchy, OG tags, favicon |
| **layout-semantics** | Semantic HTML5, lang, viewport, alt text, form labels, nesting |
| **structured-data** | JSON-LD presence, required schema types, article dates, breadcrumbs |
| **content-quality** | Word count, paragraph structure, heading density, empty links |
| **geo-ai** | FAQ/Q&A patterns, definitions, author, dates, AI-extractable structure |
| **performance** | Render-blocking scripts, image dimensions, lazy loading, HTML size |
| **trust-legal** | Contact info, social links, privacy/about/terms pages, copyright |

### Output

Three artifacts in `audit-output/`:

- **`audit.report.md`** — Human-readable report with per-page findings and a prioritized work plan
- **`audit.workplan.json`** — Machine-readable task list sorted by severity, ready for fix agents
- **`audit.pages.json`** — Per-page metadata and findings with selectors/evidence
- **`audit.site.json`** — Site-wide findings and aggregate statistics

## Quick Start

### Requirements

- Node.js 18+

### Install

```bash
git clone https://github.com/anthropic/site-audit-agent.git
cd site-audit-agent
npm install
```

### Run

```bash
# Audit a live site
npm run audit -- run --url "https://example.com"

# With options
npm run audit -- run \
  --url "https://example.com" \
  --site-type blog \
  --locale ru \
  --max-pages 30 \
  --max-depth 2 \
  --output ./my-audit
```

### Using a config file

```bash
cp audit.config.example.yaml audit.config.yaml
# Edit audit.config.yaml
npm run audit -- run
```

### Audit a local project

Start your dev server first, then:

```bash
npm run audit -- run --local ./my-project --port 3000
```

## CLI Options

| Option | Default | Description |
| --- | --- | --- |
| `--url <url>` | — | Target URL to audit |
| `--local <path>` | — | Local project path (needs running dev server) |
| `--port <port>` | `3000` | Dev server port for local mode |
| `--config <path>` | `audit.config.yaml` | Config file path |
| `--max-pages <n>` | `50` | Max pages to crawl |
| `--max-depth <n>` | `3` | Max link depth |
| `--site-type <type>` | `landing` | `landing\|blog\|saas\|docs\|ecommerce\|corporate` |
| `--locale <locale>` | `en` | Site locale |
| `--output <dir>` | `./audit-output` | Output directory |
| `--json-only` | `false` | Skip Markdown report |

## Using with Cursor (AI fix agents)

After the audit, use the included agent prompts to fix issues:

1. Run the audit → get `audit-output/audit.workplan.json`
2. Open the project in Cursor
3. Reference the appropriate fix agent prompt from `agents/`:
   - `agents/fix-technical.md` — robots, sitemap, canonical, redirects
   - `agents/fix-content.md` — titles, descriptions, headings, content
   - `agents/fix-layout.md` — semantic HTML, a11y, viewport
   - `agents/fix-seo.md` — JSON-LD, AI readiness, performance, trust pages
4. Tell the agent: "Read `audit-output/audit.workplan.json` and fix all [category] issues"

The `agents/orchestrator.md` prompt can coordinate the entire fix workflow.

## Architecture

```
src/
├── cli.ts              # CLI entry point
├── config.ts           # Config loader (YAML + defaults + CLI overrides)
├── orchestrator.ts     # Coordinates crawl → checks → reports
├── fetch.ts            # HTTP fetcher, robots.txt, sitemap, crawler
├── parse.ts            # HTML → PageMeta extraction
├── types.ts            # Shared TypeScript types
├── checks/             # 8 check agents (pure functions)
│   ├── index.ts
│   ├── technical-seo.ts
│   ├── meta-content.ts
│   ├── layout-semantics.ts
│   ├── structured-data.ts
│   ├── content-quality.ts
│   ├── geo-ai-ready.ts
│   ├── performance.ts
│   └── trust-legal.ts
└── report/
    ├── json-report.ts  # JSON output (pages, site, workplan)
    └── md-report.ts    # Markdown report with work plan
```

Each check agent implements the `CheckAgent` interface:
- `checkPage(ctx, config)` — per-page checks, returns `Finding[]`
- `checkSite(pages, config)` — cross-page checks, returns `Finding[]`

## Adding custom checks

Create a new file in `src/checks/`:

```typescript
import type { CheckAgent } from '../types.js';

export const myCustomAgent: CheckAgent = {
  name: 'my-check',
  checkPage(ctx, config) {
    // return Finding[]
    return [];
  },
  checkSite(pages, config) {
    return [];
  },
};
```

Register it in `src/checks/index.ts`.

## License

MIT
