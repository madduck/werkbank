# To do

Open work on Werkbank. Remove an item in the commit that finishes it. Questions
that need a decision first are in
[notes-to-future-self.md](./notes-to-future-self.md).

## Ready

- **Page the run lists.** `/runs`, `/admin/runs` and the dashboard read only the
  first 50 runs. `/runs` also splits them into current and completed in the
  browser, so either tab can look emptier than it is. `listWaitingInRun` reads
  only the first 50 tasks of a run.
- **Read the sign-in methods from the engine.** `GET /auth/methods` reports them
  (engine ADR-0076). `/login` can use it in place of `PUBLIC_AUTH_SSO` and
  `PUBLIC_AUTH_LOCAL`, which can drift from the engine.
- **Tell submission conflicts apart.** The engine names the cause of a 409, for
  example `stale_revision`, `already_submitted` or `activation_closed` (engine
  ADR-0073). The task page shows one message for all of them.
- **Show a team's runs.** `GET /runs?team=<group>` filters the runs that the
  caller can already see (engine ADR-0075). No page uses it.
- **Show links as links.** A form field with `format: uri` holds an `https` link
  to an external document (engine ADR-0082). Werkbank shows it as plain text.
  Link only `https` values, with `rel="noopener noreferrer"`.
- **Refuse unknown string formats.** `src/lib/forms/schema.ts` renders a string
  with `maxLength` and any other `format`, such as `date-time`, as a text field.
  It must report the ones it does not know as unsupported.
- **Translate the BPMN designer.** `/definitions`, `/webhooks` and
  `src/lib/bpmn/` are English only. The bpmn-js part of it needs a dependency
  decision first.
- **Set up CI:** `npm ci`, `npm run check`, `npm run check:contract`,
  `npm test`, `npm run build`.

## Tests and checks

- Test that a 409 on the task page reloads the task and keeps the user's values.
- Add live browser specs for a 409 and for sign-out.
- Do a keyboard and screen-reader pass on the task page, for every field kind.
- Try the administration pages (users, definitions, runs) on a live engine. The
  live specs use other pages.
- Try a sibling host. ADR-0064 lists the methods that the engine allows across
  origins, and `PATCH` is not among them. Saving the theme uses `PATCH`.
- Try single sign-on end to end. No test environment had an identity provider.

## Waiting for the engine

- **Progress of a run.** `RunView.active_steps` has names and people, but no
  completed steps and no step status. The engine plans
  `GET /runs/{id}/activations`.
- **Reverting a run.** Planned as `POST /runs/{id}/revert` (engine ADR-0038).
- **Voting.** The engine counts a submission as a vote. Other choices, manual
  close and vote totals are not built (engine ADR-0040).
- **Guest steps.** The design is accepted (engine ADR-0065), but the contract
  has no guest operations. Do not stub a guest path. The invitation secret
  arrives in the URL fragment, never in a path or query.
