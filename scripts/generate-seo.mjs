import { writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnv } from 'vite';
import { DEFAULT_PUBLIC_SITE_URL, getPublicSiteUrl } from './site-url.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const env = loadEnv('production', root, 'VITE_');
const configuredUrl = process.env.VITE_SITE_URL ?? env.VITE_SITE_URL;
const siteUrl = configuredUrl?.trim()
  ? getPublicSiteUrl(configuredUrl)
  : DEFAULT_PUBLIC_SITE_URL;
const publicDir = resolve(root, 'public');

if (configuredUrl?.trim() && !siteUrl) {
  console.warn('VITE_SITE_URL must be an HTTPS origin; generating noindex robots and an empty sitemap.');
}

const robots = siteUrl
  ? `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`
  : 'User-agent: *\nDisallow: /\n';

const publicPaths = ['/', '/about', '/contact', '/reviews'];
const sitemapUrls = siteUrl
  ? publicPaths
      .map((path) => `  <url><loc>${new URL(path, `${siteUrl}/`).href}</loc></url>`)
      .join('\n')
  : '';
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  sitemapUrls,
  '</urlset>',
  '',
].join('\n');

await Promise.all([
  writeFile(resolve(publicDir, 'robots.txt'), robots, 'utf8'),
  writeFile(resolve(publicDir, 'sitemap.xml'), sitemap, 'utf8'),
]);
