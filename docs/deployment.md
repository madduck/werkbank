# Deployment

Werkbank must be served from the **same origin** as the engine. Two reasons:

- The engine's session cookies are `__Host-` cookies. They are host-only, so
  they are not sent to any other host.
- `return_to` on sign-in accepts only a path on the engine's own origin.

Put a reverse proxy in front of both. It serves the built `build/` directory for
everything except the engine's paths, which go to the engine.

## Caddy

    example.org {
        handle /api/* {
            reverse_proxy 127.0.0.1:8000
        }
        handle /healthz {
            reverse_proxy 127.0.0.1:8000
        }
        handle {
            root * /srv/werkbank/build
            try_files {path} /index.html
            file_server
        }
    }

## Notes

- Sets no `Content-Security-Policy` yet. Add one at the proxy once the set of
  origins is known. Svelte injects component styles at runtime, so `style-src`
  needs `'unsafe-inline'` or nonces; decide that deliberately.
- The engine uses `Secure` cookies, so serve Werkbank over HTTPS. The Vite dev
  proxy works on `http://localhost` because browsers treat localhost as secure.
  For local development only, the engine also needs
  `PROZESSWERK_DEV_ALLOW_HTTP_LOCALHOST=1` to accept the `http://localhost`
  origin. Do not set it in production.

## Sibling-host deployment (optional, not a dependency)

Same-origin is the baseline and the only supported mode until ADR-0064 is
accepted and implemented. Do not depend on parent-domain cookies. The steps
below are for later. Werkbank is served from `ui.example.org` and the engine
from `api.example.org`. Both must share a registrable domain, for example
`example.org`. Otherwise browsers treat them as different sites and block the
cookies.

- Build Werkbank with `PUBLIC_API_ORIGIN=https://api.example.org`.
- The engine must allow `https://ui.example.org` as a browser origin, for CORS
  and for the `return_to` target. That list is configuration, not an
  interface-specific path.
- Cookies are set on `.example.org`, not the host. Any host under `example.org`
  can therefore set or overwrite them. Keep sibling subdomains free of
  user-generated content. See the threat-model entry in the draft ADR.
- Set `Content-Security-Policy` on the UI host with
  `connect-src 'self' https://api.example.org`.
