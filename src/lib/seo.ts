export type JsonLdBuilder = (siteUrl: string) => Record<string, unknown>;

const DEFAULT_PUBLIC_SITE_URL = 'https://backbench.siketechnologies.com';

export function getConfiguredSiteUrl(): string | null {
  const rawUrl = import.meta.env.VITE_SITE_URL?.trim();
  if (!rawUrl) return import.meta.env.PROD ? DEFAULT_PUBLIC_SITE_URL : null;

  try {
    const url = new URL(rawUrl);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== '/'
    ) {
      return null;
    }

    return url.origin;
  } catch {
    return null;
  }
}

export function buildBackbenchStructuredData(siteUrl: string): Record<string, unknown> {
  const companyId = 'https://siketechnologies.com/#organization';
  const creatorId = `${siteUrl}/#imran-arif-munge`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': companyId,
        name: 'SIKE Technologies',
        url: 'https://siketechnologies.com',
        logo: `${siteUrl}/android-chrome-512x512.png`,
      },
      {
        '@type': 'Organization',
        '@id': `${siteUrl}/#organization`,
        name: 'Backbench',
        alternateName: 'Backbench student platform',
        url: siteUrl,
        logo: `${siteUrl}/android-chrome-512x512.png`,
        slogan: 'From Backbench to Big Things.',
        description: 'A learning and growth platform for polytechnic and diploma students in India.',
        founder: { '@id': creatorId },
        parentOrganization: { '@id': companyId },
      },
      {
        '@type': 'Person',
        '@id': creatorId,
        name: 'Imran Arif Munge',
        jobTitle: 'Founder, Creator & Developer of Backbench',
        url: `${siteUrl}/about`,
        image: `${siteUrl}/imran-munge.jpg`,
        worksFor: { '@id': companyId },
        description: 'Founder, creator, and developer of Backbench, a student learning and growth platform by SIKE Technologies.',
      },
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        name: 'Backbench',
        alternateName: 'Backbench student platform',
        url: siteUrl,
        publisher: { '@id': `${siteUrl}/#organization` },
        inLanguage: 'en-IN',
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${siteUrl}/#software`,
        name: 'Backbench',
        applicationCategory: 'EducationalApplication',
        operatingSystem: 'Web',
        url: siteUrl,
        description:
          'A learning and growth platform for polytechnic and diploma students in India, with study notes, past papers, exam practice, mentorship, communities, and opportunities.',
        creator: { '@id': creatorId },
        publisher: { '@id': `${siteUrl}/#organization` },
      },
    ],
  };
}

export function buildFounderProfileStructuredData(siteUrl: string): Record<string, unknown> {
  const graph = buildBackbenchStructuredData(siteUrl) as {
    '@context': string;
    '@graph': Array<Record<string, unknown>>;
  };

  graph['@graph'].push({
    '@type': 'ProfilePage',
    '@id': `${siteUrl}/about#webpage`,
    url: `${siteUrl}/about`,
    name: 'Imran Arif Munge | Founder of Backbench',
    mainEntity: { '@id': `${siteUrl}/#imran-arif-munge` },
  });

  return graph;
}
