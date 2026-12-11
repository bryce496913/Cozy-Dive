import { describe, expect, it } from 'vitest';
import { platformProfile, resolvePlatform } from '../src/platform/platform';
import {
  missingRequirements,
  probeCapabilities,
} from '../switch/compat/runtimeReport';
import {
  BREWSER_TESTS_APP_DIR,
  brewserManifest,
  brewserTestsManifest,
  sdCardAppPath,
} from '../switch/app-manifest';
import { COMPAT_STAGES, switchBuildOptions } from '../switch/build-config';

describe('platform selection', () => {
  it('defaults to browser for absent or unknown values', () => {
    expect(resolvePlatform(undefined)).toBe('browser');
    expect(resolvePlatform('')).toBe('browser');
    expect(resolvePlatform('Switch')).toBe('browser');
    expect(resolvePlatform('switch')).toBe('switch');
  });
  it('keeps browser profile identical to v0.1 behaviour', () => {
    const p = platformProfile('browser');
    expect(p.pointerLock).toBe(true);
    expect(p.gamepadControls).toBe(false);
    expect(p.diagnosticsByDefault).toBe(false);
  });
  it('switch profile swims by gamepad, without pointer lock', () => {
    const p = platformProfile('switch');
    expect(p.pointerLock).toBe(false);
    expect(p.gamepadControls).toBe(true);
    expect(p.diagnosticsByDefault).toBe(true);
  });
});

describe('capability probe', () => {
  it('reports everything missing on an empty global without throwing', () => {
    const report = probeCapabilities({});
    expect(report.webgl).toBe('missing');
    expect(report.gamepad).toBe('missing');
    expect(report.glRenderer).toBe('unavailable');
    expect(missingRequirements(report)).toEqual([
      'requestAnimationFrame',
      'performanceNow',
      'typedArrays',
      'webgl',
    ]);
  });
  it('detects storage that throws as an error, not available', () => {
    const report = probeCapabilities({
      localStorage: {
        setItem: () => {
          throw new Error('quota');
        },
      },
    });
    expect(report.localStorage).toBe('error');
  });
  it('detects APIs and WebGL through an injected canvas factory', () => {
    const gl = {
      RENDERER: 1,
      VERSION: 2,
      MAX_TEXTURE_SIZE: 3,
      getParameter: (k: number) =>
        ({ 1: 'NV gm20b', 2: 'WebGL 2.0', 3: 16384 })[k],
    };
    const report = probeCapabilities(
      {
        requestAnimationFrame: () => 0,
        performance: { now: () => 0 },
        Float32Array,
        navigator: { getGamepads: () => [] },
      },
      () => ({ getContext: () => gl }),
    );
    expect(report.webgl2).toBe('available');
    expect(report.glRenderer).toBe('NV gm20b');
    expect(report.maxTextureSize).toBe(16384);
    expect(report.gamepad).toBe('available');
    expect(report.pointerLock).toBe('missing');
    expect(missingRequirements(report)).toEqual([]);
  });
  it('survives a canvas factory that throws', () => {
    const report = probeCapabilities({}, () => {
      throw new Error('no canvas');
    });
    expect(report.webgl).toBe('error');
  });
});

describe('switch build configuration', () => {
  it('uses relative asset paths, its own output dir and the platform flag', () => {
    const options = switchBuildOptions();
    expect(options.base).toBe('./');
    expect(options.build.outDir).toBe('dist-switch');
    expect(options.define['import.meta.env.VITE_PLATFORM']).toBe('"switch"');
    expect(Object.keys(options.build.rollupOptions.input)).toEqual([
      'main',
      'compat',
      ...COMPAT_STAGES,
    ]);
  });
  it('produces a manifest without network access that frees PLUS for pause', () => {
    const m = brewserManifest('0.1.0');
    expect(m.entry).toBe('index.html');
    expect(m.permissions).not.toContain('network');
    expect(m.allowed_origins).toEqual([]);
    expect(m.exitGame).toBe('MINUS');
    expect(m.hideMouseDocked && m.hideMouseUndocked).toBe(true);
    expect(sdCardAppPath()).toBe('switch/brewser/apps/cozy-diver/');
  });
  it('adds a separate test-menu app that keeps the cursor for links', () => {
    const t = brewserTestsManifest('0.1.0');
    expect(t.entry).toBe('switch-compat.html');
    expect(t.id).not.toBe(brewserManifest('0.1.0').id);
    expect(t.hideMouseDocked || t.hideMouseUndocked).toBe(false);
    expect(t.permissions).not.toContain('network');
    expect(sdCardAppPath(BREWSER_TESTS_APP_DIR)).toBe(
      'switch/brewser/apps/cozy-diver-nx-tests/',
    );
  });
});
