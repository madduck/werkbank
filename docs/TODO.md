# To do

Open work on Werkbank. Remove an item in the commit that finishes it. Questions
that need a decision first are in
[notes-to-future-self.md](./notes-to-future-self.md).

## Waiting for the engine

- **Voting.** People can approve or block a vote (engine ADR-0127). Abstaining,
  closing a vote by hand, majorities and vote totals are not built in the engine
  (ADR-0040).
- **Guest steps.** The design is accepted (engine ADR-0065), but the contract
  has no guest operations. Do not stub a guest path. The invitation secret
  arrives in the URL fragment, never in a path or query.
