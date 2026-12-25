# To do

Open work on Werkbank. Remove an item in the commit that finishes it. Questions
that need a decision first are in
[notes-to-future-self.md](./notes-to-future-self.md).

## Tests and checks

- Listen to the task page with a real screen reader, such as NVDA or Orca: fill
  in every kind of field, then have a submission refused. `e2e/keyboard.e2e.ts`
  checks the keyboard, the focus, and the names and descriptions.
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
