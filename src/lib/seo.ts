export type JsonLdBuilder = (siteUrl: string) => Record<string, unknown>;

export function getConfiguredSiteUrl(): string | null {
  const rawUrl = import.meta.env.VITE_SITE_URL?.trim();
  if (!rawUrl) return null;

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
      },
      {
        '@type': 'Person',
        '@id': creatorId,
        name: 'Imran Arif Munge',
        jobTitle: 'Founder, Creator & Developer of Backbench',
        url: `${siteUrl}/about`,
      },
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        name: 'Backbench',
        url: siteUrl,
        publisher: { '@id': companyId },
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
          'A student platform for study resources, exam preparation, student communities, mentorship, opportunities, and projects.',
        creator: { '@id': creatorId },
        publisher: { '@id': companyId },
      },
    ],
  };
}
