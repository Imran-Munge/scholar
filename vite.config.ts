import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig, loadEnv} from 'vite';
import {DEFAULT_PUBLIC_SITE_URL, getPublicSiteUrl} from './scripts/site-url.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({mode, command}) => {
  const env = loadEnv(mode, __dirname, 'VITE_');
  const configuredSiteUrl = process.env.VITE_SITE_URL ?? env.VITE_SITE_URL;
  const siteUrl = configuredSiteUrl?.trim()
    ? getPublicSiteUrl(configuredSiteUrl)
    : command === 'build'
      ? DEFAULT_PUBLIC_SITE_URL
      : null;

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'backbench-index-seo',
        transformIndexHtml(html) {
          if (!siteUrl) return html;

          const canonicalUrl = new URL('/', siteUrl).href;
          const imageUrl = new URL('/og/backbench.png', siteUrl).href;
          const structuredData = {
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'Organization',
                '@id': 'https://siketechnologies.com/#organization',
                name: 'SIKE Technologies',
                url: 'https://siketechnologies.com',
                logo: new URL('/android-chrome-512x512.png', siteUrl).href,
              },
              {
                '@type': 'Organization',
                '@id': `${siteUrl}/#organization`,
                name: 'Backbench',
                alternateName: 'Backbench student platform',
                url: siteUrl,
                logo: new URL('/android-chrome-512x512.png', siteUrl).href,
                slogan: 'From Backbench to Big Things.',
                description:
                  'A learning and growth platform for polytechnic and diploma students in India.',
                founder: { '@id': `${siteUrl}/#imran-arif-munge` },
                parentOrganization: { '@id': 'https://siketechnologies.com/#organization' },
              },
              {
                '@type': 'Person',
                '@id': `${siteUrl}/#imran-arif-munge`,
                name: 'Imran Arif Munge',
                jobTitle: 'Founder, Creator & Developer of Backbench',
                url: `${siteUrl}/about`,
                image: new URL('/imran-munge.jpg', siteUrl).href,
                worksFor: { '@id': 'https://siketechnologies.com/#organization' },
                description:
                  'Founder, creator, and developer of Backbench, a student learning and growth platform by SIKE Technologies.',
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
                creator: { '@id': `${siteUrl}/#imran-arif-munge` },
                publisher: { '@id': `${siteUrl}/#organization` },
              },
            ],
          };
          const tags = [
            `<link rel="canonical" href="${canonicalUrl}" />`,
            '<meta name="googlebot" content="index, follow, max-image-preview:large" />',
            `<meta property="og:url" content="${canonicalUrl}" />`,
            '<meta property="og:site_name" content="Backbench" />',
            '<meta property="og:locale" content="en_IN" />',
            `<meta property="og:image" content="${imageUrl}" />`,
            '<meta property="og:image:type" content="image/png" />',
            '<meta property="og:image:width" content="1200" />',
            '<meta property="og:image:height" content="630" />',
            '<meta property="og:image:alt" content="Backbench — From Backbench to Big Things" />',
            `<meta name="twitter:image" content="${imageUrl}" />`,
            '<meta name="twitter:image:alt" content="Backbench — From Backbench to Big Things" />',
            `<script id="backbench-jsonld" type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, '\\u003c')}</script>`,
          ].join('\n    ');

          const indexableHtml = html.replace(
            /<meta\s+name="robots"\s+content="noindex, nofollow"\s*\/>/,
            '<meta name="robots" content="index, follow, max-image-preview:large" />',
          );

          return indexableHtml.replace('</head>', `    ${tags}\n  </head>`);
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
