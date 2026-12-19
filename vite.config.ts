import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

/**
 * Ensures Vite-emitted production stylesheet links are ordered before JS
 * entry scripts and modulepreloads so the browser prioritizes CSS first.
 */
function cssBeforeModulepreload(): Plugin {
  return {
    name: 'amaan-css-before-modulepreload',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const cssLinks: string[] = [];
        const stripped = html.replace(
          /[ \t]*<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']\/assets\/[^"']+\.css["'][^>]*>\s*/gi,
          (match) => {
            cssLinks.push(match.trim());
            return '';
          }
        );
        if (cssLinks.length === 0) return html;
        const firstScriptOrPreload = stripped.search(
          /<(?:script\b[^>]*type=["']module["']|link\b[^>]*rel=["']modulepreload["'])/i
        );
        if (firstScriptOrPreload === -1) return html;
        return (
          stripped.slice(0, firstScriptOrPreload) +
          cssLinks.join('\n    ') +
          '\n    ' +
          stripped.slice(firstScriptOrPreload)
        );
      },
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), cssBeforeModulepreload()],
    define: {
      // Secret removed to comply with security guidelines
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    server: {
      watch: {
        ignored: ['**/dist/**', '**/supabase/**', '**/.aistudio/**'],
      },
    },
    build: {
      target: 'es2022',
      minify: 'esbuild',
      cssCodeSplit: true,
      sourcemap: false,
      chunkSizeWarningLimit: 800,
      rollupOptions: {
        output: {
          manualChunks(id) {
            const normalized = id.replace(/\\/g, '/');
            if (!normalized.includes('/node_modules/')) return undefined;
            if (/\/node_modules\/(?:react|react-dom|scheduler)\//.test(normalized)) {
              return 'vendor-react';
            }
            if (/\/node_modules\/(?:react-router|react-router-dom|@remix-run\/router)\//.test(normalized)) {
              return 'vendor-router';
            }
            if (/\/node_modules\/@supabase\//.test(normalized)) {
              return 'vendor-supabase';
            }
            if (/\/node_modules\/lucide-react\//.test(normalized)) {
              return 'vendor-icons';
            }
            if (/\/node_modules\/(?:clsx|tailwind-merge|class-variance-authority)\//.test(normalized)) {
              return 'vendor-ui';
            }
            if (/\/node_modules\/(?:recharts|victory-vendor|d3-[^/]+)\//.test(normalized)) {
              return 'vendor-charts';
            }
            if (/\/node_modules\/(?:@tiptap|prosemirror[^/]*)\//.test(normalized)) {
              return 'vendor-editor';
            }
            return undefined;
          },
        },
      },
    },
  };
});
