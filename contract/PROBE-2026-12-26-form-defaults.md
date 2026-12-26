# Engine probe, form defaults, 2026-12-26

Scope: defaults and read-only fields in task and start forms (engine ADR-0126).
Engine commit 6d2f419.

## Observed

- The OpenAPI document generated at 6d2f419 is identical to
  `contract/openapi.json`. Field codes such as `read_only` are not listed in it.
- The engine's integration tests ran against PostgreSQL. They show:
  - A field left out of `data` or `kickoff` stores its `default`. This includes
    a suggested date.
  - A field sent as null or `""` stays blank.
  - A read-only field with another value returns 422 with
    `fields: {"<name>": "read_only"}`, and nothing is stored.
  - A definition returns `x-pw-read-only` and `x-pw-internal` in `start_form`.

## Not observed

- Werkbank was not run against this engine. Its side is covered by unit tests
  and stubbed browser tests.
