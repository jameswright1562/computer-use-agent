import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// https://vite.dev/config/
export default defineConfig({
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: {
            '@computer-use-agent/shared': path.resolve(__dirname, '../../packages/shared/src/index.ts'),
            '@computer-use-agent/ui': path.resolve(__dirname, '../../packages/ui/src/index.ts'),
        },
    },
    server: {
        proxy: {
            '/agent': 'http://localhost:3000',
            '/settings': 'http://localhost:3000',
        },
    },
});
