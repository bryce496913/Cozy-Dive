export const SWITCH_OUT_DIR = 'dist-switch';
export const COMPAT_STAGES = [
  'stage1-boot',
  'stage2-three',
  'stage3-assets',
  'stage4-underwater',
] as const;

/**
 * Brewser runs V8 (ES2022 is safe) and, per its v0.1.131 notes, resolves Vite
 * ESM chunks from local files. Relative `base` keeps every URL file-relative so
 * no dev server or absolute origin is needed. Inputs are relative to the
 * project root (Vite's working directory for npm scripts).
 */
export function switchBuildOptions() {
  const input: Record<string, string> = {
    main: 'index.html',
    compat: 'switch/compat/index.html',
  };
  for (const stage of COMPAT_STAGES)
    input[stage] = `switch/compat/${stage}.html`;
  return {
    base: './',
    // Explicit platform flag consumed by src/platform/platform.ts.
    define: { 'import.meta.env.VITE_PLATFORM': JSON.stringify('switch') },
    build: {
      outDir: SWITCH_OUT_DIR,
      emptyOutDir: true,
      target: 'es2022',
      // A single inline-free chunk graph; no modulepreload polyfill fetches.
      modulePreload: { polyfill: false },
      assetsInlineLimit: 0,
      sourcemap: true,
      rollupOptions: { input },
    },
  };
}
