import fs from 'node:fs';
import path from 'node:path';
import type { AuditResult } from '../types.js';

export function writeJsonReport(result: AuditResult, outputDir: string): string {
  fs.mkdirSync(outputDir, { recursive: true });

  // ─── Pages report ──────────────────────────────────────────
  const pagesPath = path.join(outputDir, 'audit.pages.json');
  const pagesData = result.pages.map((p) => ({
    url: p.url,
    statusCode: p.statusCode,
    meta: p.meta,
    findingsCount: p.findings.length,
    findings: p.findings.map((f) => ({
      id: f.id,
      agent: f.agent,
      severity: f.severity,
      engine: f.engine,
      title: f.title,
      description: f.description,
      fix: f.fix,
      selector: f.selector,
      evidence: f.evidence,
    })),
  }));
  fs.writeFileSync(pagesPath, JSON.stringify(pagesData, null, 2), 'utf-8');

  // ─── Site report ───────────────────────────────────────────
  const sitePath = path.join(outputDir, 'audit.site.json');
  fs.writeFileSync(sitePath, JSON.stringify(result.site, null, 2), 'utf-8');

  // ─── Work plan (prioritized fix list) ──────────────────────
  const workPlanPath = path.join(outputDir, 'audit.workplan.json');
  const allFindings = [
    ...result.pages.flatMap((p) => p.findings),
    ...result.site.findings,
  ];

  const severityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

  const sorted = [...allFindings].sort(
    (a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9),
  );

  // Deduplicate by id (keep first occurrence with url)
  const seen = new Set<string>();
  const deduped = sorted.filter((f) => {
    const key = `${f.id}::${f.url ?? 'site'}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const workPlan = {
    generatedAt: result.timestamp,
    totalTasks: deduped.length,
    tasks: deduped.map((f, idx) => ({
      priority: idx + 1,
      id: f.id,
      severity: f.severity,
      engine: f.engine,
      agent: f.agent,
      title: f.title,
      description: f.description,
      fix: f.fix,
      url: f.url ?? null,
      selector: f.selector ?? null,
      evidence: f.evidence ?? null,
    })),
  };

  fs.writeFileSync(workPlanPath, JSON.stringify(workPlan, null, 2), 'utf-8');

  return outputDir;
}
