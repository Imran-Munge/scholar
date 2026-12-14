import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig, loadEnv} from 'vite';
import {getPublicSiteUrl} from './scripts/site-url.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, __dirname, 'VITE_');
  const siteUrl = getPublicSiteUrl(process.env.VITE_SITE_URL ?? env.VITE_SITE_URL);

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
          const tags = [
            `<link rel="canonical" href="${canonicalUrl}" />`,
            `<meta property="og:url" content="${canonicalUrl}" />`,
            `<meta property="og:image" content="${imageUrl}" />`,
            '<meta property="og:image:alt" content="Backbench — From Backbench to Big Things" />',
            `<meta name="twitter:image" content="${imageUrl}" />`,
          ].join('\n    ');

          return html.replace('</head>', `    ${tags}\n  </head>`);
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
