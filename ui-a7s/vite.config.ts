import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import site from './site.config.json' with { type: 'json' }

export default defineConfig({
  define: {
    __OFFICIAL_DEMO__: false,
    __OFFICIAL_LAUNCH_LINK__: false,
    __TEST_PROTECTION__: false,
    __SITE_SEO__: JSON.stringify(site.seo),
  },
  publicDir: false,
  server: { host: '127.0.0.1', port: 4187, strictPort: true, headers: { 'X-Robots-Tag': 'noindex, nofollow' } },
  plugins: [tanstackStart({
    server: { entry: 'bds-local-server.ts' },
    pages: ['/', '/workspace/', '/workspace/invoice-generator/', '/workspace/estimate-generator/', '/workspace/quote-generator/', '/invoice-templates/']
      .map((path) => ({ path })),
    prerender: { enabled: true, crawlLinks: false, autoSubfolderIndex: true },
  }), react()],
})
