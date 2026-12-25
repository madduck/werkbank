# To do

Open work on Werkbank. Remove an item in the commit that finishes it. Questions
that need a decision first are in
[notes-to-future-self.md](./notes-to-future-self.md).

## Waiting for the engine

- **Failed single sign-on.** If someone cancels at the identity provider, or the
  provider fails, the engine answers with JSON, and that is all the person sees.
  The engine needs a way to send them back to `/login`, which then says what
  happened. Add the case to `e2e/live-sso.e2e.ts`.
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
