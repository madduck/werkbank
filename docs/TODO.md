# To do

Open work on Werkbank. Remove an item in the commit that finishes it. Questions
that need a decision first are in
[notes-to-future-self.md](./notes-to-future-self.md).

## Ready

- **Page the run lists.** `/runs` and `/admin/runs` read only the first 50 runs.
  `/runs` also splits them into current and completed in the browser, so either
  tab can look emptier than it is. `listWaitingInRun` reads only the first 50
  tasks of a run.
- **Show a team's runs.** `GET /runs?team=<group>` filters the runs that the
  caller can already see (engine ADR-0075). No page uses it.
- **Show links as links.** A form field with `format: uri` is meant for an
  `https` link to an external document (engine ADR-0082). Werkbank shows it as
  plain text. The engine must first check the value and say which deliverables
  are links. Link only `https` values, with `rel="noopener noreferrer"`.
- **Translate the BPMN designer.** `/definitions`, `/webhooks` and
  `src/lib/bpmn/` are English only. bpmn-js takes its texts from a `translate`
  module that can be replaced without a new dependency.
- **Set up CI:** `npm ci`, `npm run check`, `npm run check:contract`,
  `npm run format:check`, `npm test`, `npm run build`.

## Tests and checks

- Add live browser specs for a 409 and for sign-out.
- Do a keyboard and screen-reader pass on the task page, for every field kind.
- Try the administration pages (users, definitions, runs) on a live engine. The
  live specs use other pages.
- Try a sibling host (engine ADR-0064).
- Try single sign-on end to end. No test environment had an identity provider.

## Waiting for the engine

- **Progress of a run.** `RunView.active_steps` has names and people, but no
  completed steps and no step status. The engine plans
  `GET /runs/{id}/activations`.
- **Reverting a run.** Planned as `POST /runs/{id}/revert` (engine ADR-0038).
- **Voting.** On a `pw:quorum` step, the engine counts each submission as a vote
  for the proposal. Other choices, manual close and vote totals are not built
  (engine ADR-0040).
- **Guest steps.** The design is accepted (engine ADR-0065), but the contract
  has no guest operations. Do not stub a guest path. The invitation secret
  arrives in the URL fragment, never in a path or query.
