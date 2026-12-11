export const SWITCH_OUT_DIR = 'dist-switch';
export const COMPAT_STAGES = [
  'stage1-boot',
  'stage2-three',
  'stage3-assets',
  'stage3-probe',
  'stage4-underwater',
  'stage5-aquarium',
] as const;

/**
 * Brewser runs V8 (ES2022 is safe) and, per its v0.1.131 notes, resolves Vite
 * ESM chunks from local files. Relative `base` keeps every URL file-relative so
 * no dev server or absolute origin is needed. Inputs are relative to the
 * project root (Vite's working directory for npm scripts). Test pages sit at the
 * root beside index.html (like the benchmark pages): with a relative base,
 * the game resolves `BASE_URL` asset paths against the page's own folder.
 */
export function switchBuildOptions() {
  const input: Record<string, string> = {
    main: 'index.html',
    compat: 'switch-compat.html',
  };
  for (const stage of COMPAT_STAGES) input[stage] = `switch-${stage}.html`;
  return {
    base: './',
    // Explicit platform flag consumed by src/platform/platform.ts.
    define: { 'import.meta.env.VITE_PLATFORM': JSON.stringify('switch') },
    build: {
      outDir: SWITCH_OUT_DIR,
      emptyOutDir: true,
      target: 'es2022',
      // No modulepreload polyfill (it fetches); Brewser's own scanner walks the imports.
      modulePreload: { polyfill: false },
      sourcemap: true,
      rollupOptions: { input },
    },
  };
}
