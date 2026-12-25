# Deployment

Serve Werkbank from the **same origin** as the engine. This is the baseline. A
sibling host is optional (see below).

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

## Sibling-host deployment (optional)

Werkbank is served from `ui.example.org` and the engine from `api.example.org`
(engine ADR-0064). Both must share a registrable domain, for example
`example.org`. Otherwise browsers treat them as different sites and block the
cookies. This mode was not yet tested with Werkbank.

- Build Werkbank with `PUBLIC_API_ORIGIN=https://api.example.org`.
- The engine must list `https://ui.example.org` in `browser_origins`. That
  allows cross-origin requests, the `return_to` target and the update socket.
- The session cookies stay `__Host-` cookies on `api.example.org`. They are
  never set on the parent domain.
- Set `Content-Security-Policy` on the UI host with
  `connect-src 'self' https://api.example.org wss://api.example.org`.
