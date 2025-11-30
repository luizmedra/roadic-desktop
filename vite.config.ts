import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

// FIX: Define __dirname in an ES module environment.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    // Aumenta o limite de aviso para 1000kB (1MB) pois é um app Desktop local
    chunkSizeWarningLimit: 1000, 
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html')
      },
      output: {
        manualChunks: {
          // Separa o React em um arquivo próprio
          'react-vendor': ['react', 'react-dom'],
          // Separa a biblioteca de IA do Google (geralmente pesada)
          'genai-vendor': ['@google/genai'],
          // Separa utilitários menores
          'utils-vendor': ['idb', 'lamejs']
        }
      }
    },
    target: 'esnext',
    minify: 'esbuild'
  },
  server: {
    port: 5173,
    strictPort: true,
    host: 'localhost'
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src')
    }
  },
  optimizeDeps: {
    include: ['react', 'react-dom', 'idb', 'lamejs']
  },
  define: {
    global: 'globalThis'
  }
});