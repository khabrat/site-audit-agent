import * as cheerio from 'cheerio';
import type { CheckAgent, Finding, PageContext, PageResult, AuditConfig } from '../types.js';

export const trustLegalAgent: CheckAgent = {
  name: 'trust-legal',

  checkPage(ctx: PageContext, _config: AuditConfig): Finding[] {
    const findings: Finding[] = [];
    const $ = cheerio.load(ctx.html);

    // ─── Contact signals on page ──────────────────────────────
    const bodyHtml = $('body').html() ?? '';
    const hasEmail = /[\w.-]+@[\w.-]+\.\w{2,}/.test(bodyHtml);
    const hasPhone = /(\+?\d[\d\s\-()]{7,})/.test(bodyHtml);
    const hasMessenger = $('a[href*="t.me"], a[href*="wa.me"], a[href*="whatsapp"], a[href*="telegram"]').length > 0;

    if (!hasEmail && !hasPhone && !hasMessenger) {
      findings.push({
        id: 'trust-no-contact-on-page',
        agent: 'trust-legal',
        severity: 'low',
        engine: 'all',
        title: 'No contact information visible on page',
        description: 'Visible contact info increases user trust and supports E-E-A-T signals.',
        fix: 'Add email, phone, or messenger link to the footer or a visible section.',
        url: ctx.url,
      });
    }

    // ─── Social links ─────────────────────────────────────────
    const socialPatterns = ['facebook.com', 'twitter.com', 'x.com', 'linkedin.com', 'instagram.com', 'youtube.com', 'vk.com', 'github.com'];
    const socialLinks = $('a[href]')
      .filter((_, el) => socialPatterns.some((p) => ($(el).attr('href') ?? '').includes(p)))
      .length;
    if (socialLinks === 0) {
      findings.push({
        id: 'trust-no-social',
        agent: 'trust-legal',
        severity: 'low',
        engine: 'all',
        title: 'No social media links found',
        description: 'Social presence signals legitimacy to both users and search engines.',
        fix: 'Add links to official social media profiles in the footer.',
        url: ctx.url,
      });
    }

    // ─── Copyright year ───────────────────────────────────────
    const bodyText = $('body').text();
    const copyrightMatch = bodyText.match(/©\s*(\d{4})/);
    if (copyrightMatch) {
      const year = parseInt(copyrightMatch[1], 10);
      const currentYear = new Date().getFullYear();
      if (year < currentYear - 1) {
        findings.push({
          id: 'trust-outdated-copyright',
          agent: 'trust-legal',
          severity: 'low',
          engine: 'all',
          title: `Copyright year is outdated (${year})`,
          description: 'An old copyright year signals the site may be abandoned.',
          fix: `Update copyright year to ${currentYear} or use a dynamic year.`,
          url: ctx.url,
          evidence: `© ${year}`,
        });
      }
    }

    return findings;
  },

  checkSite(pages: PageResult[], config: AuditConfig): Finding[] {
    const findings: Finding[] = [];
    const urls = pages.map((p) => p.url.toLowerCase());

    // ─── Essential pages by site type ─────────────────────────
    const requiredPages = getRequiredPages(config.site.type);
    for (const req of requiredPages) {
      const found = urls.some((u) => req.patterns.some((p) => u.includes(p)));
      if (!found) {
        findings.push({
          id: `trust-missing-${req.id}`,
          agent: 'trust-legal',
          severity: req.severity,
          engine: 'all',
          title: `Missing "${req.label}" page`,
          description: req.description,
          fix: req.fix,
        });
      }
    }

    // ─── HTTPS consistency ────────────────────────────────────
    const httpPages = pages.filter((p) => p.url.startsWith('http://'));
    if (httpPages.length > 0 && pages.some((p) => p.url.startsWith('https://'))) {
      findings.push({
        id: 'trust-mixed-protocol',
        agent: 'trust-legal',
        severity: 'high',
        engine: 'all',
        title: 'Mixed HTTP and HTTPS pages',
        description: `${httpPages.length} page(s) served over HTTP while others use HTTPS.`,
        fix: 'Redirect all HTTP URLs to HTTPS.',
        evidence: httpPages.slice(0, 3).map((p) => p.url).join(', '),
      });
    }

    return findings;
  },
};

interface RequiredPage {
  id: string;
  label: string;
  patterns: string[];
  severity: 'critical' | 'high' | 'medium' | 'low';
  description: string;
  fix: string;
}

function getRequiredPages(siteType: string): RequiredPage[] {
  const base: RequiredPage[] = [
    {
      id: 'privacy',
      label: 'Privacy Policy',
      patterns: ['/privacy', '/policy', '/конфиденциальност'],
      severity: 'high',
      description: 'Privacy policy is legally required in most jurisdictions and expected by search engines.',
      fix: 'Create a /privacy page with your data collection and processing practices.',
    },
    {
      id: 'contacts',
      label: 'Contacts',
      patterns: ['/contact', '/контакт', '/feedback', '/обратная-связь'],
      severity: 'medium',
      description: 'A contact page builds trust and is an E-E-A-T signal.',
      fix: 'Create a /contacts page with email, phone, address, or contact form.',
    },
  ];

  if (siteType !== 'docs') {
    base.push({
      id: 'about',
      label: 'About',
      patterns: ['/about', '/о-компании', '/о-нас', '/о-проекте'],
      severity: 'medium',
      description: 'An about page establishes credibility and authoritativeness.',
      fix: 'Create an /about page explaining who is behind the site and their expertise.',
    });
  }

  if (['ecommerce', 'saas'].includes(siteType)) {
    base.push({
      id: 'terms',
      label: 'Terms of Service',
      patterns: ['/terms', '/tos', '/условия', '/пользовательское-соглашение'],
      severity: 'high',
      description: 'Terms of service are legally important for commercial sites.',
      fix: 'Create a /terms page with your service terms and conditions.',
    });
  }

  return base;
}
