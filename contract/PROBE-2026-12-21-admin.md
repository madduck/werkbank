# Engine probe, administration changes, 2026-12-21

Scope: `POST /users/{user_id}/reactivate`, `POST /users/{user_id}/display-name`
and the `local_login` field of `GET /users`. Engine commits 535322f, 835b09d and
cb7000f on branch `feature/user-reactivation-display-name`.

## Observed

- `contract/openapi.json` was regenerated from the engine at cb7000f. The script
  called `create_app` with throwaway settings and a database engine that never
  connects, then `app.openapi()`. Nothing was served and no request was sent to
  a server.
- The document has 34 paths, up from 32. The two new paths are
  `/api/v1/users/{user_id}/reactivate` and
  `/api/v1/users/{user_id}/display-name`.
- `UserPage.items` now refers to `UserEntry`. It adds `local_login` (boolean,
  required).
- `POST /api/v1/users` still returns `UserView`, which has no `local_login`.
- The display-name body is `DisplayNameChange`, with one field, `display_name`.

## Not observed

- No live run. This machine has no PostgreSQL server binary, and the Docker
  daemon is not running. The engine could not start against a database, so no
  request was made to it.
- The behaviour below comes from the engine's documentation and tests. Those
  were read, not run.

## Taken from the engine (not observed here)

- Reactivate returns 204. An active account also returns 204 and changes
  nothing. An unknown account returns 404. A non-administrator gets 403. The
  same key for another account returns 409 `idempotency_conflict`. Sources:
  `docs/api.md` (Administration), `tests/integration/test_reactivation.py`.
- Display name returns 204. An account without a local login returns 404. An
  invalid name returns 422 with problem type `invalid_request` and `fields`
  keyed by `display_name`. The validator code in `fields` is not confirmed.
  Source: `src/prozesswerk/api/__init__.py` (validation handler) and
  `tests/integration/test_display_names.py`.
- The same key with another name returns 409 `idempotency_conflict`.

## To check on a live engine

- Reactivate, then sign in as the account again. Sessions ended by deactivation
  stay ended.
- Display name for a local account, an OIDC-only account and a name with a
  control character. Record the exact 422 body.
- Confirm `GET /api/v1/users` returns `local_login` for each item.
