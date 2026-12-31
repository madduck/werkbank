# Deployment

Serve Werkbank from the **same origin** as the engine. This is the baseline. A
sibling host is optional (see below).

`npm run build` writes a Node server to `build/`. Start it with `node build`. It
listens on port 3000, or on `PORT`, and on every address unless `HOST` is set.

Put a reverse proxy in front of both. It sends the engine's paths to the engine
and everything else to Werkbank.

## Caddy

    example.org {
        handle /api/* {
            reverse_proxy 127.0.0.1:8000
        }
        handle /healthz {
            reverse_proxy 127.0.0.1:8000
        }
        handle {
            reverse_proxy 127.0.0.1:3000
        }
    }

## Compose

`deploy/compose.yaml` runs PostgreSQL, the engine, Werkbank and Caddy. Caddy
sends the engine's paths to the engine and everything else to Werkbank. The
stack publishes one port, 41414, over plain HTTP. A TLS proxy must stand in
front of it, because browsers do not keep the engine's cookies over HTTP.

The images have not been run together yet.

You need Docker Compose 2.30 or later. The images come from Docker Hub: the
engine is `docker.io/madduck/prozesswerk` and Werkbank is
`docker.io/madduck/werkbank`. With Podman, use `docker compose` and set
`DOCKER_HOST` to Podman's socket.

### First start

Run these commands in `deploy/`.

1. Create the settings file:

       umask 077
       cp .env.example .env

   Git ignores it. Keep it private.

2. Fill in `.env`. The comments explain each setting. Generate each password and
   key with `openssl rand -hex 32`. `.env` holds every default, copied from
   `.env.example`. To change a default, edit `.env`, not `compose.yaml`, then run
   `docker compose up --detach` again. Unset any `PROZESSWERK_*` variables in your
   shell, because they override `.env`.
3. Start the stack:

       docker compose up --detach

   To build Werkbank from this checkout instead, add `--build`.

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

If the proxy runs on the same host, set `PROZESSWERK_BIND=127.0.0.1`. Otherwise
allow only that proxy to reach port 41414.

Caddy believes `X-Forwarded-For` from private networks. Set
`PROZESSWERK_TRUSTED_PROXIES` to the address of your proxy to narrow this. If a
container engine hides client addresses, as some rootless setups do, all direct
connections seem to come from a private address. Port 41414 must then not be
reachable by anyone but the proxy.

### Sign-in

Local accounts are on. To turn them off, set
`PROZESSWERK_LOCALAUTH_ENABLED=false`. For single sign-on, fill in that part of
`.env` and register `PROZESSWERK_ORIGIN` plus `/api/v1/auth/callback` with the
provider. The sign-in page shows the methods that the engine reports.

### Database

The stack runs its own PostgreSQL container by default. To use another server:

1. Create the database, the roles and the logins there. See "PostgreSQL roles"
   in the engine's `docs/operations.md`.
2. Set `PROZESSWERK_DB_HOST` to the server, set `PROZESSWERK_DB_PORT` if it is
   not 5432, and remove `COMPOSE_PROFILES=database`. Do not use `localhost`,
   which is the container itself. `PROZESSWERK_DB_ENDPOINT` in `.env` is derived
   from these settings, so change the settings, not the endpoint.
3. For a server on another machine, set
   `PROZESSWERK_DB_OPTIONS=?sslmode=require`. Otherwise the connection can be
   unencrypted. This option does not check the server's certificate.

The stack migrates the database in both cases. A change of server does not move
any data.

### Backup and upgrade

The stack makes no backups. To back up its own container, use the name from
`PROZESSWERK_DB_NAME`:

    docker compose exec -T postgres pg_dump -U postgres -Fc prozesswerk > backup.dump

The dump does not contain the roles or `.env`. Keep a copy of `.env` too:
without the keys in it, stored secrets cannot be read.

If your `.env` is from before 2026-12-29, rename these variables first. The old
names no longer work:

| Old name                                | New name                                 |
| --------------------------------------- | ---------------------------------------- |
| `PWK_DB_PASSWORD`                       | `PROZESSWERK_DB_ADMIN_PASSWORD`          |
| `PWK_MIGRATOR_PASSWORD`, and so on      | `PROZESSWERK_DB_MIGRATOR_PASSWORD`       |
| `PWK_DB_NAME`, and other `PWK_DB_*`     | `PROZESSWERK_DB_NAME`, and so on         |
| `PWK_ORIGIN`, `PWK_BIND`                | `PROZESSWERK_ORIGIN`, `PROZESSWERK_BIND` |
| `PWK_TRUSTED_PROXIES`                   | `PROZESSWERK_TRUSTED_PROXIES`            |
| `PROZESSWERK_SESSION__SIGNING_KEY`      | `PROZESSWERK_SESSION_SIGNING_KEY`        |
| `PROZESSWERK_SECRETS__ACTIVE`           | `PROZESSWERK_WEBHOOKS_ACTIVE_KEY`        |
| `PROZESSWERK_SECRETS__KEYS`             | `PROZESSWERK_WEBHOOKS_KEYS`              |
| `PROZESSWERK_FEDERATION__KEYS__ACTIVE`  | `PROZESSWERK_OIDC_ACTIVE_KEY`            |
| other `PROZESSWERK_FEDERATION__*__NAME` | `PROZESSWERK_OIDC_NAME`                  |

Two settings changed their form:

- `COMPOSE_PROFILES=database` replaces `PWK_DB_CONTAINERS`. Add it if you use
  the stack's own database. Without it, the database does not start.
- `PROZESSWERK_DB_HOST` takes no port. Put the port in `PROZESSWERK_DB_PORT`.

Compose stops if a required key is missing, so a renamed key shows at the first
start.

Since this change, `.env` must also contain these keys. Copy them from `.env.example`: `PROZESSWERK_BIND`,
`PROZESSWERK_TRUSTED_PROXIES`, `PROZESSWERK_DB_HOST`, `PROZESSWERK_DB_PORT`,
`PROZESSWERK_DB_OPTIONS` (it may be empty), `PROZESSWERK_DB_ENDPOINT` and
`PROZESSWERK_LOCALAUTH_ENABLED`.

To upgrade, make a backup, update this checkout and run:

    docker compose pull
    docker compose up --detach
    docker compose restart web

This migrates the database before the new engine starts. The last command makes
Caddy read a changed `Caddyfile`.

The stack uses the `latest` engine and Werkbank. To stay on one version, replace
`latest` in `compose.yaml` with a `sha-…` tag. Do not go back to an older engine
after a migration without restoring the backup.

`docker compose down` keeps the data. `docker compose down --volumes` deletes
it.

## Werkbank's image on its own

The image holds Node and the build. It serves the files over plain HTTP on port
3000, as an unprivileged user. It does not forward requests to the engine, so
put a reverse proxy in front that sends `/api/*` and `/healthz` there, as in
`deploy/Caddyfile`.

## Notes

- Sets no `Content-Security-Policy` yet. Two things in the build need an
  exception from a strict policy:
  - Every page has an inline script that starts SvelteKit. It differs between
    pages and builds, so `script-src` needs its hash or a nonce. SvelteKit's
    `csp` option can add one and send the header.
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
