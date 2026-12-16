import { useEffect } from 'react';
import { getConfiguredSiteUrl, type JsonLdBuilder } from '@/src/lib/seo';

type SeoProps = {
  title: string;
  description: string;
  path: string;
  noIndex?: boolean;
  structuredData?: JsonLdBuilder;
};

function setMeta(attribute: 'name' | 'property', key: string, value: string | null) {
  const selector = `meta[${attribute}="${key}"]`;
  const existing = document.head.querySelector<HTMLMetaElement>(selector);

  if (value === null) {
    existing?.remove();
    return;
  }

  const element = existing ?? document.createElement('meta');
  element.setAttribute(attribute, key);
  element.content = value;
  if (!existing) document.head.append(element);
}

export function Seo({
  title,
  description,
  path,
  noIndex = false,
  structuredData,
}: SeoProps) {
  const siteUrl = getConfiguredSiteUrl();
  const canonicalUrl = siteUrl ? new URL(path, `${siteUrl}/`).href : null;

  useEffect(() => {
    document.title = title;

    const robots = noIndex || !siteUrl ? 'noindex, nofollow' : 'index, follow, max-image-preview:large';
    const imageUrl = siteUrl ? new URL('/og/backbench.png', siteUrl).href : null;

    setMeta('name', 'description', description);
    setMeta('name', 'robots', robots);
    setMeta('name', 'googlebot', robots);
    setMeta('name', 'twitter:card', imageUrl ? 'summary_large_image' : 'summary');
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', description);
    setMeta('name', 'twitter:image', imageUrl);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('property', 'og:type', 'website');
    setMeta('property', 'og:site_name', 'Backbench');
    setMeta('property', 'og:locale', 'en_IN');
    setMeta('property', 'og:url', canonicalUrl);
    setMeta('property', 'og:image', imageUrl);
    setMeta('property', 'og:image:alt', imageUrl ? 'Backbench — From Backbench to Big Things' : null);
    setMeta('name', 'twitter:image:alt', imageUrl ? 'Backbench — From Backbench to Big Things' : null);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonicalUrl) {
      canonical ??= document.createElement('link');
      canonical.rel = 'canonical';
      canonical.href = canonicalUrl;
      if (!canonical.isConnected) document.head.append(canonical);
    } else {
      canonical?.remove();
    }

    let jsonLd = document.head.querySelector<HTMLScriptElement>('#backbench-jsonld');
    const jsonLdData = siteUrl && structuredData ? structuredData(siteUrl) : null;
    if (jsonLdData) {
      jsonLd ??= document.createElement('script');
      jsonLd.id = 'backbench-jsonld';
      jsonLd.type = 'application/ld+json';
      jsonLd.textContent = JSON.stringify(jsonLdData).replace(/</g, '\\u003c');
      if (!jsonLd.isConnected) document.head.append(jsonLd);
    } else {
      jsonLd?.remove();
    }
  }, [canonicalUrl, description, noIndex, siteUrl, structuredData, title]);

  return null;
}
