# Werkbank

The Svelte 5 user interface for
[Prozesswerk](https://github.com/madduck/prozesswerk). Werkbank is a static
single-page app. It calls the engine's `/api/v1` with the browser's cookies. Its
container image only serves the built files, with Node.

It is served from the engine's origin (the baseline). A sibling host under the
same registrable domain is optional: set `PUBLIC_API_ORIGIN`, and see engine
ADR-0064.

See [AGENTS.md](./AGENTS.md) for the rules, [docs/TODO.md](./docs/TODO.md) for
open work, [docs/notes-to-future-self.md](./docs/notes-to-future-self.md) for
open decisions, and [docs/deployment.md](./docs/deployment.md) for how to serve
it.

## Run everything

`deploy/` holds a Docker Compose stack with Werkbank, the engine, PostgreSQL and
Caddy behind one port. Follow
[docs/deployment.md](./docs/deployment.md#compose).

## Develop

Start the engine locally first. Its development API listens on port 8002 (see
the engine's `docs/repository-setup.md`). Then run this in the Werkbank
checkout:

    npm install
    PROZESSWERK_URL=http://127.0.0.1:8002 npm run dev -- --host localhost --port 5173 --strictPort

Vite proxies `/api` to `PROZESSWERK_URL` (default `http://127.0.0.1:8002`), so
the browser sees one origin, as in production.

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

The tests start their own dev server: on port 5173 in the main checkout, and on
a port of its own in each worktree under `.worktrees/`. They stop with an error
if that port is taken or if another dev server runs in the same checkout. Stop
that server first.

The `live-login` spec needs an origin that the engine accepts for live updates.
In a worktree, choose the port from the engine's setting:

    E2E_PORT=5173

## Check

    npm run check
    npm run check:contract
    npm run format:check
    npm test
    npm run build

GitHub runs the same checks on pull requests and on `main`, and the browser
tests that need no engine. There they run against the build. To do the same
here, run `npm run build`, then the browser tests with `CI=1`.
