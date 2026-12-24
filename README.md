# Werkbank

The Svelte 5 user interface for
[Prozesswerk](https://github.com/madduck/prozesswerk). Werkbank is a static
single-page app. It has no server of its own: it calls the engine's `/api/v1`
with the browser's cookies, and the engine serves the sign-in pages.

It is served from the engine's origin (the baseline). A sibling host under the
same registrable domain is optional: set `PUBLIC_API_ORIGIN`, and see ADR-0064,
which is proposed and not yet implemented.

See [AGENTS.md](./AGENTS.md) for the rules and the open decisions, and
[docs/deployment.md](./docs/deployment.md) for how to serve it.

## Develop

Start the engine locally first. Its development API listens on port 8002 (see
the engine's `docs/repository-setup.md`). Then run this in the Werkbank
checkout:

    npm install
    PROZESSWERK_URL=http://127.0.0.1:8002 PUBLIC_AUTH_LOCAL=true PUBLIC_AUTH_SSO=false npm run dev -- --host localhost --port 5173 --strictPort

Vite proxies `/api` to `PROZESSWERK_URL` (default `http://127.0.0.1:8002`), so
the browser sees one origin, as in production.

`PUBLIC_AUTH_SSO=false` hides the single sign-on link. Without OIDC on the
engine, that link would open the engine's own chooser, which Werkbank users must
not see (AGENTS.md section 2). The default stays `true` for production builds.

Open the UI at `http://localhost:5173`. Live updates need the engine to accept
that origin. Set both variables on the engine, then restart it:

    PROZESSWERK_DEV_ALLOW_HTTP_LOCALHOST=1
    PROZESSWERK_AUTH__WEBSOCKET_ORIGINS='["http://localhost:5173"]'

The first variable is for development only: never set it on a deployed engine.
Without both, the socket is refused. `127.0.0.1` gets no live updates.

Browser tests run headless Chromium through Playwright. Point `CHROMIUM_PATH` at
the Chromium binary itself so Playwright does not download its own. Use
`/usr/lib/chromium/chromium`, not the `/usr/bin/chromium` wrapper, which sources
`/etc/chromium.d` and fails where that directory is absent:

    CHROMIUM_PATH=/usr/lib/chromium/chromium npx playwright test --reporter=line

The `live-login` spec signs in as `jane` on the real engine. It needs the engine
on port 8002 with the two variables above, and the path to the engine's dev
password file. Without that path the spec is skipped:

    PROZESSWERK_DEV_PASSWORD_FILE=/path/to/prozesswerk/.dev/password

The tests start their own dev server on port 5173. Stop any dev server already
using that port first, because a reused server must also run with
`PUBLIC_AUTH_LOCAL=true`.

## Check

    npm run check
    npm run check:contract
    npm test
    npm run build

## Sign-in configuration

Werkbank's `/login` page offers the methods the build is told about. These flags
must match the engine:

    PUBLIC_AUTH_SSO=true     # default; set false if OIDC is not configured on the engine
    PUBLIC_AUTH_LOCAL=true   # set when local accounts are enabled on the engine

The engine's chooser is not used by Werkbank. See AGENTS.md section 2.

## Toast duration

Messages such as "Done" after a submission show as toasts. They disappear after
`PUBLIC_TOAST_SECONDS` seconds (default 5). Set it at build time:

    PUBLIC_TOAST_SECONDS=8 npm run build
