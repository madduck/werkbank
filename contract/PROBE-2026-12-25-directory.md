# Engine probe, participant directory, 2026-12-25

Scope: `GET /api/v1/directory` and the `Directory` schemas. Engine commit
abb92ff on the engine's local branch `feature/participant-directory`, not yet
on `main`.

## Observed

- `contract/openapi.json` was regenerated from the engine at abb92ff. The script
  ran `app.py` with throwaway settings, as in `tests/contract/test_app.py`.
  Nothing was served and no request was sent.
- The document has 33 operations, and the new path is the only one added.
- `DirectoryPerson` has `provider`, `subject`, `display_name` and `is_active`.
  `DirectoryGroup` has `name`. `Directory` has `people` and `groups`.
- `include_inactive` is an optional boolean query parameter. It defaults to
  false.

## Not observed

- No live run against a database. The engine's integration tests check the
  behaviour (designer and administrator access, refusal for other members,
  deactivated accounts, and the absence of sign-in fields), but the Werkbank
  side was not checked against a running engine.
- Werkbank's editor was tested against stubbed responses only.
