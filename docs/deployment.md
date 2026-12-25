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

## Compose

`deploy/compose.yaml` runs PostgreSQL, the engine and Caddy with the Werkbank
build. It publishes one port, 41414, over plain HTTP. A TLS proxy must stand in
front of it, because browsers do not keep the engine's cookies over HTTP.

You need Docker Compose 2.30 or later, and a checkout of the engine next to this
one, at `../prozesswerk`. With Podman, use `docker compose` and set `DOCKER_HOST`
to Podman's socket.

1. In `deploy/`, copy `.env.example` to `.env`, and `.env.engine.example` to
   `.env.engine`. Run `chmod 600` on both, then fill them in. Unset any `PWK_*`
   variables in your shell, because they override `.env`.
2. Start the stack:

       docker compose up --build --detach

3. Create the first administrator:

       docker compose exec api pwk admin bootstrap jane

4. Point the TLS proxy at port 41414. It must:
   - set `X-Forwarded-For` to the client's address;
   - pass WebSocket upgrades;
   - leave query strings out of its logs, because sign-in callbacks carry a
     code;
   - set HSTS and a request size limit.

The stack runs its own PostgreSQL container by default. To use another server,
set `PWK_DB_HOST` to it and `PWK_DB_CONTAINERS` to `0`. Create the database and
roles there first: see "Run in containers" in the engine's `docs/operations.md`.

If the TLS proxy runs on the same host, set `PWK_BIND=127.0.0.1`. Otherwise
allow only that proxy to reach port 41414.

Caddy believes `X-Forwarded-For` from private networks. Set
`PWK_TRUSTED_PROXIES` to the address of your proxy to narrow this. If a container
engine hides client addresses, as some rootless setups do, all direct
connections seem to come from a private address. Port 41414 must then not be
reachable by anyone but the proxy.

For single sign-on, register `PWK_ORIGIN` plus `/api/v1/auth/callback` with the
provider. The build shows both sign-in methods.

To upgrade, back up the database, update both checkouts and run step 2 again.
`docker compose down` keeps the data. `down --volumes` deletes it.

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
