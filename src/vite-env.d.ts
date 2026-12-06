/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** 'switch' for the experimental Nintendo Switch (Brewser) build. */
  readonly VITE_PLATFORM?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
