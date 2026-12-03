import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['validation/loading-construction-profile.test.ts'],
    testTimeout: 120000,
  },
});
