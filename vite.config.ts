import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import pkg from './package.json';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react()],
      // Versione della parte web: la confronta l'aggiornamento automatico (services/appUpdater.ts)
      define: {
        __WEB_VERSION__: JSON.stringify(pkg.version),
        // Neve stimata: solo nell'app di prova (scripts/test-telefono/prova.sh)
        __NEVE_PROVA__: JSON.stringify(process.env.NEVE_PROVA === '1'),
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
