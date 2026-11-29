import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],

  // Required for FFmpeg.wasm SharedArrayBuffer support
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },

  build: {
    target: 'esnext',
    // LCP: split vendor from app for better caching
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          'ffmpeg-vendor': ['@ffmpeg/ffmpeg'],
        },
      },
    },
    // Raise chunk warning threshold since ffmpeg.wasm is large
    chunkSizeWarningLimit: 20000,
    // Generate source maps for Vercel error tracking
    sourcemap: false,
    // Minify
    minify: 'esbuild',
  },

  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg'],
  },
});
