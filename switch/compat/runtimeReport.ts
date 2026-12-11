/**
 * Runtime capability probe. It takes the global object as a parameter so the
 * logic is testable without a browser and never throws on missing APIs.
 */
export type CapabilityState = 'available' | 'missing' | 'error';

export interface CapabilityReport {
  requestAnimationFrame: CapabilityState;
  performanceNow: CapabilityState;
  typedArrays: CapabilityState;
  promises: CapabilityState;
  localStorage: CapabilityState;
  indexedDB: CapabilityState;
  pointerLock: CapabilityState;
  gamepad: CapabilityState;
  webAudio: CapabilityState;
  resizeObserver: CapabilityState;
  matchMedia: CapabilityState;
  webAssembly: CapabilityState;
  worker: CapabilityState;
  webgl: CapabilityState;
  webgl2: CapabilityState;
  glRenderer: string;
  glVersion: string;
  maxTextureSize: number | null;
  screen: string;
}

type Probe = Record<string, unknown>;

const has = (scope: Probe, key: string): CapabilityState => {
  try {
    return typeof scope[key] === 'undefined' || scope[key] === null
      ? 'missing'
      : 'available';
  } catch {
    return 'error';
  }
};

interface ContextFactory {
  getContext(id: string): unknown;
}

function glInfo(context: unknown): {
  renderer: string;
  version: string;
  maxTexture: number | null;
} {
  const gl = context as WebGLRenderingContext;
  try {
    return {
      renderer: String(gl.getParameter(gl.RENDERER)),
      version: String(gl.getParameter(gl.VERSION)),
      maxTexture: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)),
    };
  } catch {
    return { renderer: 'unknown', version: 'unknown', maxTexture: null };
  }
}

export function probeCapabilities(
  scope: Probe,
  makeCanvas?: () => ContextFactory,
): CapabilityReport {
  const nav = (scope.navigator ?? {}) as Probe;
  const doc = (scope.document ?? {}) as Probe;
  const perf = (scope.performance ?? {}) as Probe;
  const element = (doc.documentElement ?? {}) as Probe;
  let localStorage: CapabilityState = 'missing';
  try {
    const store = scope.localStorage as Storage | undefined;
    if (store) {
      store.setItem('cozy-diver.probe', '1');
      store.removeItem('cozy-diver.probe');
      localStorage = 'available';
    }
  } catch {
    localStorage = 'error';
  }
  let webgl: CapabilityState = 'missing',
    webgl2: CapabilityState = 'missing';
  let info = {
    renderer: 'unavailable',
    version: 'unavailable',
    maxTexture: null as number | null,
  };
  if (makeCanvas) {
    try {
      const gl2 = makeCanvas().getContext('webgl2');
      if (gl2) {
        webgl2 = 'available';
        info = glInfo(gl2);
      }
      const gl1 = makeCanvas().getContext('webgl');
      if (gl1) {
        webgl = 'available';
        if (webgl2 !== 'available') info = glInfo(gl1);
      }
    } catch {
      webgl = webgl === 'available' ? webgl : 'error';
      webgl2 = webgl2 === 'available' ? webgl2 : 'error';
    }
  }
  const screen = (scope.screen ?? {}) as Probe;
  return {
    requestAnimationFrame: has(scope, 'requestAnimationFrame'),
    performanceNow: typeof perf.now === 'function' ? 'available' : 'missing',
    typedArrays: has(scope, 'Float32Array'),
    promises: has(scope, 'Promise'),
    localStorage,
    indexedDB: has(scope, 'indexedDB'),
    pointerLock:
      typeof element.requestPointerLock === 'function'
        ? 'available'
        : 'missing',
    gamepad: typeof nav.getGamepads === 'function' ? 'available' : 'missing',
    webAudio:
      has(scope, 'AudioContext') === 'available'
        ? 'available'
        : has(scope, 'webkitAudioContext'),
    resizeObserver: has(scope, 'ResizeObserver'),
    matchMedia:
      typeof scope.matchMedia === 'function' ? 'available' : 'missing',
    webAssembly: has(scope, 'WebAssembly'),
    worker: has(scope, 'Worker'),
    webgl,
    webgl2,
    glRenderer: info.renderer,
    glVersion: info.version,
    maxTextureSize: info.maxTexture,
    screen: `${String(scope.innerWidth ?? '?')}×${String(scope.innerHeight ?? '?')} (screen ${String(screen.width ?? '?')}×${String(screen.height ?? '?')}, dpr ${String(scope.devicePixelRatio ?? '?')})`,
  };
}

/** APIs the main game cannot start without, in its current form. */
export function missingRequirements(report: CapabilityReport): string[] {
  const required: (keyof CapabilityReport)[] = [
    'requestAnimationFrame',
    'performanceNow',
    'typedArrays',
    'webgl',
  ];
  return required.filter((key) => report[key] !== 'available');
}
