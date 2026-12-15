/**
 * NX-001 (hardware finding, stage 3P): in Brewser a Worker made from a Blob URL
 * never answers, so three's DRACOLoader and KTX2Loader (which build their
 * decoder workers that way) wait forever and the tank never finishes loading.
 *
 * Switch build only: run those worker scripts on the main thread instead. The
 * script is evaluated once, in its own scope object that stands in for the
 * worker global (`self`, `onmessage`, `postMessage`, `addEventListener`), and
 * messages are passed asynchronously in both directions. Transferred buffers
 * are handed over by reference, which is what a transfer amounts to anyway.
 * Decoding now blocks the main thread while it runs; load times may grow.
 */

type MessageHandler = (event: { data: unknown }) => void;

/** What the worker script sees as its global scope. */
export interface WorkerScope {
  self: WorkerScope;
  onmessage: MessageHandler | null;
  postMessage(data: unknown, transfer?: unknown): void;
  addEventListener(type: string, handler: MessageHandler): void;
  removeEventListener(type: string, handler: MessageHandler): void;
  close(): void;
}

/** Runs a classic worker script against `scope` (bare `onmessage =` lands on it). */
export type ScriptRunner = (source: string, scope: WorkerScope) => void;

// `with` routes the script's bare globals (onmessage, postMessage) to the scope
// object; that needs a sloppy-mode function, hence the Function constructor.
const defaultRunner: ScriptRunner = (source, scope) => {
  const run = new Function('__scope', `with (__scope) {\n${source}\n}`) as (
    s: WorkerScope,
  ) => void;
  run(scope);
};

const later = (fn: () => void): void => {
  setTimeout(fn, 0);
};

/**
 * A real Worker receives a structured clone of each message (transferred
 * buffers move instead of copying). That matters: DRACOLoader posts the same
 * decoderConfig object to every worker, and each one hangs its own callback on
 * it and hands it to the decoder as its module object.
 */
export function cloneMessage(data: unknown, transfer?: unknown): unknown {
  if (typeof structuredClone !== 'function') return data;
  const list = Array.isArray(transfer)
    ? (transfer as Transferable[])
    : undefined;
  try {
    return structuredClone(data, list ? { transfer: list } : undefined);
  } catch {
    return data;
  }
}

export class MainThreadWorker {
  onmessage: MessageHandler | null = null;
  onerror: ((event: { message: string; error: unknown }) => void) | null = null;
  private readonly listeners = new Set<MessageHandler>();
  private readonly scopeListeners = new Set<MessageHandler>();
  private readonly ready: Promise<void>;
  private closed = false;
  private readonly scope: WorkerScope;

  constructor(source: Promise<string>, runner: ScriptRunner = defaultRunner) {
    const scope: WorkerScope = {
      self: undefined as unknown as WorkerScope,
      onmessage: null,
      postMessage: (data, transfer) => {
        if (this.closed) return;
        const copy = cloneMessage(data, transfer);
        later(() => this.deliver(copy));
      },
      addEventListener: (type, handler) => {
        if (type === 'message') this.scopeListeners.add(handler);
      },
      removeEventListener: (type, handler) => {
        if (type === 'message') this.scopeListeners.delete(handler);
      },
      close: () => this.terminate(),
    };
    // `self.X` must also find the page's globals (DRACOLoader looks up
    // `self['Float32Array']`), while writes stay on the scope.
    scope.self = new Proxy(scope, {
      get: (target, key) =>
        key in target ? Reflect.get(target, key) : Reflect.get(globalThis, key),
      set: (target, key, value) => Reflect.set(target, key, value),
    });
    this.scope = scope;
    this.ready = source.then((text) => runner(text, scope));
    this.ready.catch((error: unknown) => this.fail(error));
  }

  postMessage(message: unknown, transfer?: unknown): void {
    if (this.closed) return;
    const data = cloneMessage(message, transfer);
    this.ready.then(
      () =>
        later(() => {
          if (this.closed) return;
          const event = { data };
          try {
            this.scope.onmessage?.(event);
            for (const handler of this.scopeListeners) handler(event);
          } catch (error) {
            this.fail(error);
          }
        }),
      () => undefined,
    );
  }

  addEventListener(type: string, handler: MessageHandler): void {
    if (type === 'message') this.listeners.add(handler);
  }

  removeEventListener(type: string, handler: MessageHandler): void {
    if (type === 'message') this.listeners.delete(handler);
  }

  terminate(): void {
    this.closed = true;
    this.listeners.clear();
    this.scopeListeners.clear();
  }

  private deliver(data: unknown): void {
    if (this.closed) return;
    const event = { data };
    this.onmessage?.(event);
    for (const handler of this.listeners) handler(event);
  }

  private fail(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    this.onerror?.({ message, error });
  }
}

let installed = false;

/**
 * Replaces `Worker` so that Blob-URL workers run on the main thread; any other
 * URL still gets the runtime's own Worker. Idempotent.
 */
export function installMainThreadWorkers(
  target: typeof globalThis = globalThis,
): boolean {
  if (installed) return false;
  installed = true;
  const blobs = new Map<string, Blob>();
  const create = target.URL.createObjectURL.bind(target.URL);
  const revoke = target.URL.revokeObjectURL.bind(target.URL);
  target.URL.createObjectURL = (object: Blob | MediaSource): string => {
    const url = create(object);
    if (object instanceof Blob) blobs.set(url, object);
    return url;
  };
  target.URL.revokeObjectURL = (url: string): void => {
    blobs.delete(url);
    revoke(url);
  };
  const Native = target.Worker as typeof Worker | undefined;
  const Replacement = function (
    this: unknown,
    url: string | URL,
    options?: WorkerOptions,
  ): Worker | MainThreadWorker {
    const key = String(url);
    const blob = blobs.get(key);
    if (blob) return new MainThreadWorker(blob.text());
    if (key.startsWith('blob:') || !Native)
      return new MainThreadWorker(fetch(key).then((r) => r.text()));
    return new Native(url, options);
  };
  target.Worker = Replacement as unknown as typeof Worker;
  return true;
}
