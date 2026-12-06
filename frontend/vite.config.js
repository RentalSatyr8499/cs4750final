import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    assetsInclude: ['**/*.mov'],
    base: './',
    server: {
        proxy: {
            '^/api(?:/|$)': {
                target: process.env.BACKEND_PROXY_TARGET || 'http://127.0.0.1:8000',
                rewrite: path => path.replace(/^\/api(?=\/|$)/, '')
            },
            '^/browse-api(?:/|$)': {
                target: process.env.BACKEND_BROWSE_PROXY_TARGET || 'http://127.0.0.1:8001',
                rewrite: path => path.replace(/^\\/browse-api(?=\\/|$)/, '')
            }
        }
    },
    test: {
        environment: 'jsdom',
        setupFiles: './src/test-setup.js',
        include: ['src/**/*.test.{js,jsx}'],
        restoreMocks: true
    }
});
