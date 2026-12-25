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

The images have not been built and run together yet.

You need Docker Compose 2.30 or later, and a checkout of the engine next to this
one, at `../prozesswerk`. With Podman, use `docker compose` and set
`DOCKER_HOST` to Podman's socket.

### First start

Run these commands in `deploy/`.

1. Create the settings files and the database superuser password:

       umask 077
       cp .env.example .env
       cp .env.engine.example .env.engine
       openssl rand -hex 32 > .env.postgres

   Git ignores all three files. Keep them private.

2. Fill in `.env` and `.env.engine`. The comments explain each setting.
   `PWK_DB_PASSWORD_FILE` is the absolute path of `.env.postgres`, and
   `PWK_ENGINE_ENV_FILE` is the absolute path of `.env.engine`. Unset any
   `PWK_*` variables in your shell, because they override `.env`.
3. Start the stack:

       docker compose up --build --detach

   If it does not start, run `docker compose logs`.

4. Create the first administrator. The command asks for a password:

       docker compose exec api pwk admin bootstrap jane

5. Set up the TLS proxy as described below, then sign in at your public origin.

### TLS proxy

Forward the public origin to port 41414. The proxy must:

- set `X-Forwarded-For` to the client's address;
- pass WebSocket upgrades;
- leave query strings out of its logs, because sign-in callbacks carry a code;
- set HSTS and a request size limit.

If the proxy runs on the same host, set `PWK_BIND=127.0.0.1`. Otherwise allow
only that proxy to reach port 41414.

Caddy believes `X-Forwarded-For` from private networks. Set
`PWK_TRUSTED_PROXIES` to the address of your proxy to narrow this. If a
container engine hides client addresses, as some rootless setups do, all direct
connections seem to come from a private address. Port 41414 must then not be
reachable by anyone but the proxy.

### Sign-in

Local accounts are on. For single sign-on, fill in that part of `.env.engine`
and register `PWK_ORIGIN` plus `/api/v1/auth/callback` with the provider. The
build shows both methods. Without a provider, the single sign-on link opens the
engine's own sign-in page.

### Database

The stack runs its own PostgreSQL container by default. To use another server:

1. Create the database, the roles and the logins there. See "PostgreSQL roles"
   in the engine's `docs/operations.md`.
2. Set `PWK_DB_HOST` to the server and `PWK_DB_CONTAINERS` to `0`. Do not use
   `localhost`, which is the container itself.
3. For a server on another machine, set `PWK_DB_OPTIONS=?sslmode=require`.
   Otherwise the connection can be unencrypted. This option does not check the
   server's certificate.

The stack migrates the database in both cases. A change of server does not move
any data.

### Backup and upgrade

The stack makes no backups. To back up its own container, use the name from
`PWK_DB_NAME`:

    docker compose exec -T postgres pg_dump -U postgres -Fc prozesswerk > backup.dump

The dump does not contain the roles or the settings files. Keep copies of the
settings files too: without the keys in `.env.engine`, stored secrets cannot be
read.

To upgrade, make a backup, update both checkouts and run
`docker compose up --build --detach` again. It migrates the database before the
new engine starts.

`docker compose down` keeps the data. `docker compose down --volumes` deletes
it.

## Notes

- Sets no `Content-Security-Policy` yet. Two things in the build need an
  exception from a strict policy:
  - `index.html` has an inline script that starts SvelteKit. It changes with
    every build, so `script-src` needs its hash. SvelteKit's `csp` option can
    generate it.
  - Some markup has inline `style` attributes, so `style-src-attr` needs
    `'unsafe-inline'`. No styles are injected at runtime.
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
