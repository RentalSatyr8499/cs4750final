import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    plugins: [react()],
    base: './',
    server: {
        allowedHosts: ['.cloudshell.dev'],
        proxy: {
            '^/api(?:/|$)': {
                target: process.env.BACKEND_PROXY_TARGET || 'http://127.0.0.1:8000',
                rewrite: path => path.replace(/^\/api(?=\/|$)/, '')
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