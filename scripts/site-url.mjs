export const DEFAULT_PUBLIC_SITE_URL = 'https://backbench.siketechnologies.com';

export function getPublicSiteUrl(rawUrl) {
  if (!rawUrl) return null;

  try {
    const url = new URL(rawUrl.trim());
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
