---
name: werkbank-browser-tests
description:
  Run and write the Werkbank browser tests (Playwright e2e specs, headless
  Chromium). Use when running or writing a Playwright spec, when a live spec
  signs in to the engine or checks the update socket, when Chromium fails to
  start or reports a sandbox error, when PROZESSWERK_DEV_PASSWORD_FILE is
  needed, or when the dev server on port 5173 is already in use.
---

# Werkbank browser tests

The browser specs live in `e2e/` and are named `*.e2e.ts`. The unit tests
(`npm test`, Vitest) are separate and do not start a browser. The Playwright
config is `playwright.config.ts`. It starts the Vite dev server on
`http://localhost:5173`.

The specs are stubbed or live:

- **Stubbed specs** (for example `e2e/rename.e2e.ts`) replace `/api/v1` with
  `page.route`. They need only the dev server. They do not need the engine.
- **The live spec** (`e2e/live-login.e2e.ts`) signs in as `jane` on the real
  engine and checks the update socket. It needs the engine running, as described
  below. Without `PROZESSWERK_DEV_PASSWORD_FILE` it is skipped.
- **The live run spec** (`e2e/live-run.e2e.ts`) starts a run of the seeded "Team
  sign-off" process, works through its first step, and checks the task and run
  pages. It writes to the development database. It cancels and archives its run
  at the end, and a run left by a crash does not affect the next one.

- **The live conflict spec** (`e2e/live-conflict.e2e.ts`) has a submission
  refused as outdated, sends it again, and signs out. It cleans up its run in
  the same way.

- **The live administration spec** (`e2e/live-admin.e2e.ts`) manages an account
  and a group, inspects a definition, and cancels and archives a run. Accounts
  cannot be deleted, so it uses one account, `live-admin-check`, and leaves it
  inactive.

- **The live sign-on spec** (`e2e/live-sso.e2e.ts`) uses single sign-on with a
  mock identity provider. Start the engine with `python -m scripts.sso` (see the
  start of that file in the engine), then set `PROZESSWERK_MOCK_SSO=1` and
  `PROZESSWERK_URL=http://127.0.0.1:8003`. Without the first it is skipped.

- **The editor spec** (`e2e/definition-editor.e2e.ts`) stubs the engine, except
  for its last test. That one has the engine check a real edit and deploys
  nothing.

## Chromium

- Set `CHROMIUM_PATH=/usr/lib/chromium/chromium`. This is the real binary, so
  Playwright does not download its own.
- Do not use `/usr/bin/chromium`. It is a wrapper that sources
  `/etc/chromium.d`, which does not exist in this sandbox.
- Run headless. There is no X display.
- `playwright.config.ts` passes `--no-sandbox` when `CHROMIUM_PATH` is set. The
  sandbox helper in `/usr/lib/chromium` is not setuid root, so Chromium cannot
  use its sandbox here. This is acceptable because the tests load only the local
  dev server and the local engine. Do not remove the flag without a reason, and
  do not add it for any other target.

## Commands

Stubbed specs only:

```sh
CHROMIUM_PATH=/usr/lib/chromium/chromium npx playwright test --reporter=line
```

Live spec, with the engine running on `127.0.0.1:8002`:

```sh
CHROMIUM_PATH=/usr/lib/chromium/chromium \
  PROZESSWERK_DEV_PASSWORD_FILE=<engine checkout>/.dev/password \
  npx playwright test --reporter=line
```

Replace `<engine checkout>` with the path to the Prozesswerk checkout. Use
`npm test` and `npm run check` as usual. They do not run the browser specs.

## The engine for the live spec

Start the engine from its checkout, as in its `docs/repository-setup.md`. Its
development API listens on `127.0.0.1:8002`. The engine must have these two
settings, so that it accepts the socket from `http://localhost:5173`:

```sh
export PROZESSWERK_DEV_ALLOW_HTTP_LOCALHOST=1
export PROZESSWERK_AUTH__WEBSOCKET_ORIGINS='["http://localhost:5173"]'
set -a; . ./.dev/server.env; set +a
uv run --locked fastapi dev --port 8002
```

- Run these lines in the engine checkout. Source `.dev/server.env` only; leave
  out `.env.local` for local accounts.
- `PROZESSWERK_DEV_ALLOW_HTTP_LOCALHOST` is a development-only switch. Never set
  it on a deployed engine.
- Check that the engine listens with `ss -ltn | rg ':8002 '`.
- Never run `env`, `printenv` or `cat` on `.dev/server.env`, and never print the
  values of these variables.

## Port 5173

Playwright reuses a server that already listens on 5173 when `CI` is unset. A
reused server may serve another checkout, and then specs fail in confusing ways.
Before a run, check that the port is free:

```sh
ss -ltn | rg ':5173 '
```

No output means the port is free. If a dev server is running, stop it first.

## The dev password

- The live spec reads the password only from the file named in
  `PROZESSWERK_DEV_PASSWORD_FILE`. Do not open that file yourself.
- Never print the password, put it in a command line, a fixture, a log, a
  screenshot or an error message.
- Playwright traces would record typed text. `live-login.e2e.ts` sets
  `trace: 'off'`. Keep it that way, and do not turn tracing on for any spec that
  types a password.
- The dev accounts are for development only. Never reuse the password.

## Writing specs

- Stub `/api/v1` with `page.route` unless the spec is explicitly live.
- A stubbed spec imports `test` and `expect` from `./stubbed`, which also stubs
  the update socket. A live spec imports them from `@playwright/test`.
- Keep live specs few. They depend on the engine's seeded data and on the
  socket.
- Use role and label locators, as the existing specs do.
- Set `trace: 'off'` in any spec that types a secret.
