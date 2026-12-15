import { FileLoader, type LoadingManager } from 'three';
import { installMainThreadWorkers } from './mainThreadWorker';

/**
 * NX-001 (hardware finding): in Brewser, three's FileLoader never settles. It
 * builds a `Request` (priority, cache, AbortSignal.any) and reads the body as a
 * stream for progress events; Brewser's own Three.js notes record the
 * equivalent hang ("r184-fetch-hang"). Every GLB and the Draco/Basis decoder
 * files load through it, so models never appear.
 *
 * Switch build only: replace FileLoader.load with a plain `fetch(url)` and a
 * whole-body read. Results, caching-by-dedupe and LoadingManager bookkeeping
 * match the original; progress is reported once, at the end.
 */
type Callbacks = {
  onLoad?: (data: unknown) => void;
  onProgress?: (event: ProgressEvent) => void;
  onError?: (error: unknown) => void;
};
const pending = new Map<string, Callbacks[]>();

export type BodyReader = (
  response: Response,
  responseType: string,
  mimeType: string | undefined,
) => Promise<unknown>;

/** Reads a whole response as FileLoader would return it (no streaming). */
export const readBody: BodyReader = async (
  response,
  responseType,
  mimeType,
) => {
  switch (responseType) {
    case 'arraybuffer':
      return response.arrayBuffer();
    case 'blob':
      return response.blob();
    case 'json':
      return response.json();
    case 'document': {
      const text = await response.text();
      return new DOMParser().parseFromString(
        text,
        (mimeType ?? 'text/html') as DOMParserSupportedType,
      );
    }
    default:
      return response.text();
  }
};

interface LoaderFields {
  path: string;
  manager: LoadingManager;
  responseType: string;
  mimeType?: string;
}

let installed = false;
/** Idempotent. Returns true when the patch was applied by this call. */
export function installSwitchShims(
  fetchImpl: typeof fetch = (input, init) => fetch(input, init),
): boolean {
  if (installed) return false;
  installed = true;
  // Blob-URL Workers never answer in Brewser (stage 3P); decode on the main thread.
  if (typeof URL.createObjectURL === 'function') installMainThreadWorkers();
  FileLoader.prototype.load = function (
    this: FileLoader & LoaderFields,
    url: string,
    onLoad?: (data: unknown) => void,
    onProgress?: (event: ProgressEvent) => void,
    onError?: (error: unknown) => void,
  ): void {
    let resolved = url ?? '';
    if (this.path !== undefined) resolved = this.path + resolved;
    resolved = this.manager.resolveURL(resolved);
    const waiting = pending.get(resolved);
    if (waiting) {
      waiting.push({ onLoad, onProgress, onError });
      return;
    }
    const callbacks: Callbacks[] = [{ onLoad, onProgress, onError }];
    pending.set(resolved, callbacks);
    const manager = this.manager;
    const responseType = this.responseType ?? '';
    const mimeType = this.mimeType;
    manager.itemStart(resolved);
    fetchImpl(resolved)
      .then((response) => {
        // file:/custom schemes may report status 0 for a successful read.
        if (response.status !== 0 && !response.ok)
          throw new Error(
            `fetch for "${response.url || resolved}" responded with ${response.status}`,
          );
        return readBody(response, responseType, mimeType);
      })
      .then(
        (data) => {
          pending.delete(resolved);
          for (const c of callbacks) c.onLoad?.(data);
          manager.itemEnd(resolved);
        },
        (error: unknown) => {
          pending.delete(resolved);
          for (const c of callbacks) c.onError?.(error);
          manager.itemError(resolved);
          manager.itemEnd(resolved);
        },
      );
  };
  return true;
}
