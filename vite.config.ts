import { defineConfig } from 'vitest/config';
import { switchBuildOptions } from './switch/build-config';

// `--mode switch` produces the experimental Brewser bundle in dist-switch/.
// Every other mode keeps the original browser build untouched.
export default defineConfig(({ mode }) => ({
  ...(mode === 'switch' ? switchBuildOptions() : {}),
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
}));
