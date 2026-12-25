/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Engine origin for sibling deployments, for example https://api.example.org. Empty = same origin. */
  readonly PUBLIC_API_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
