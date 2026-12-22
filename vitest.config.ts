import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __WEB_VERSION__: JSON.stringify('0.0.0-test'), __NEVE_PROVA__: 'true' },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
