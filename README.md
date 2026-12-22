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

Start the engine locally, then:

    npm install
    PROZESSWERK_URL=http://127.0.0.1:8000 npm run dev

Vite proxies `/api` to the engine, so the browser sees one origin, as in
production.

Open the UI at `http://localhost:5173`. Live updates need the engine to accept
that origin. For local development, the engine accepts `http://localhost` only
when it runs with `PROZESSWERK_DEV_ALLOW_HTTP_LOCALHOST=1`. This variable is for
development only: never set it on a deployed engine. `127.0.0.1` gets no live
updates.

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
