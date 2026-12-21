/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Engine origin for sibling deployments, for example https://api.example.org. Empty = same origin. */
  readonly PUBLIC_API_ORIGIN?: string;
  /** Show the single sign-on button on /login. Default "true". Set "false" if OIDC is not enabled. */
  readonly PUBLIC_AUTH_SSO?: string;
  /** Show the local username and password form on /login. Default off. Set "true" if local login is enabled. */
  readonly PUBLIC_AUTH_LOCAL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
