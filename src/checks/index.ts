import type { CheckAgent } from '../types.js';
import { technicalSeoAgent } from './technical-seo.js';
import { metaContentAgent } from './meta-content.js';
import { layoutSemanticsAgent } from './layout-semantics.js';
import { structuredDataAgent } from './structured-data.js';
import { contentQualityAgent } from './content-quality.js';
import { geoAiReadyAgent } from './geo-ai-ready.js';
import { performanceAgent } from './performance.js';
import { trustLegalAgent } from './trust-legal.js';

export const allAgents: CheckAgent[] = [
  technicalSeoAgent,
  metaContentAgent,
  layoutSemanticsAgent,
  structuredDataAgent,
  contentQualityAgent,
  geoAiReadyAgent,
  performanceAgent,
  trustLegalAgent,
];

export function getEnabledAgents(checks: Record<string, boolean>): CheckAgent[] {
  const map: Record<string, CheckAgent> = {
    technicalSeo: technicalSeoAgent,
    metaContent: metaContentAgent,
    layoutSemantics: layoutSemanticsAgent,
    structuredData: structuredDataAgent,
    contentQuality: contentQualityAgent,
    geoAi: geoAiReadyAgent,
    performance: performanceAgent,
    trustLegal: trustLegalAgent,
  };

  return Object.entries(checks)
    .filter(([, enabled]) => enabled)
    .map(([key]) => map[key])
    .filter(Boolean);
}
