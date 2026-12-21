# Engine probe, team sign-off, 2026-12-17

Run against GitHub `main` a6de437, with the team installation process (`examples/team-signoff`),
local Postgres 16. Sets up admin, seven users, three groups, the deployment and the first step.
`tests/integration/test_team_installation.py` passes on the same commit.

## Visibility (after the first step, before others act)

| Caller   | `GET /runs` lists the run | Waiting tasks | `GET /runs/{id}` | `deliverables` | `events` |
|----------|---------------------------|---------------|------------------|----------------|----------|
| jane (Designers, starter) | yes | 0 | 200 | 200 | 200 |
| mary, ben, joe, emily (Finance, actor group) | yes | 1 | 200 | 200 | 403 |
| auditor (Auditors) | yes | 0 | 200 | 403 | 200 |
| outsider (no membership) | no | 0 | **403** | **403** | — |
| any, unknown run id | — | — | **404** | **404** | — |

Findings:

1. A non-participant gets 403 for an existing run and 404 for an unknown id. The difference
   reveals which run ids exist. `docs/api.md` documents this for deliverables. The guest design
   argues the opposite for tasks (other task ids return 404, not 403). Decide one rule.
2. `GET /runs` lists every run for an auditor. The Werkbank label "Runs you take part in" was
   wrong for auditors and has been changed to "Runs you can see".
3. Deliverables return 503 when `PROZESSWERK_DATA_DATABASE_URL` is not configured. Local runs
   need the read-only `reader` role (member of `prozesswerk_data`) and that variable set.
4. Group actors see the waiting task, so each Finance member has one waiting task after the
   first step. That is the intended group-slot behaviour.
