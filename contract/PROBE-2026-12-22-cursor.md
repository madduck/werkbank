# Engine probe, task cursor and deadlines, 2026-12-22

Scope: `GET /api/v1/tasks`, `GET /api/v1/runs/{id}/tasks` and `TaskView`. Engine
commit 97c8e40 on `main`.

## Observed

- `contract/openapi.json` was regenerated from the engine at 97c8e40. The script
  ran `app.py` with throwaway settings, the same as
  `tests/contract/test_app.py`: a PostgreSQL URL that is never connected, and a
  secrets ring for the webhook routes. Nothing was served and no request was
  sent.
- The document still has 38 paths. Only schemas changed.
- The `cursor` parameter and `next_cursor` are a plain string, not a UUID, on
  both task list routes.
- `TaskView` and `RunTaskView` have `deadline_at`: a string with
  `format: date-time`, or null. It is required.

## Not observed

- No live run. The engine was not started against a database, so the ordering
  (deadline, then start time, then ID) and the null value were not checked
  against a server.
- The behaviour above comes from the engine's OpenAPI document and its change
  notes.

## Werkbank response

- The client sends `cursor` back unchanged and encoded. It never parses it.
- `deadline_at` is shown only when it is not null. Nothing sets deadlines yet,
  so no task shows one today.
- `scripts/check-contract.mjs` now requires `deadline_at` and an opaque string
  cursor on the paged task lists.
