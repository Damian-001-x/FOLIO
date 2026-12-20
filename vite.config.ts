import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    strictPort: false,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    allowedHosts: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    // The PDF.js parser is an intentional on-demand vendor chunk (about 500.15 kB); all other chunks stay below this narrow ceiling.
    chunkSizeWarningLimit: 501,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('/node_modules/')) return undefined;
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react-vendor';
          if (/\/node_modules\/(framer-motion|motion-dom|motion-utils)\//.test(id)) return 'motion-vendor';
          if (/\/node_modules\/recharts\//.test(id) || /\/node_modules\/d3-[^/]+\//.test(id)) return 'charts-vendor';
          if (/\/node_modules\/@supabase\//.test(id)) return 'supabase-vendor';
          if (/\/node_modules\/pdfjs-dist\//.test(id)) return 'pdfjs-vendor';
          if (/\/node_modules\/docx\//.test(id)) return 'docx-vendor';
          if (/\/node_modules\/jspdf\//.test(id)) return 'jspdf-vendor';
          if (/\/node_modules\/jszip\//.test(id)) return 'jszip-vendor';
          return undefined;
        },
      },
    },
  },
});
