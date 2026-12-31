# To do

Open work on Werkbank. Remove an item in the commit that finishes it. Questions
that need a decision first are in
[notes-to-future-self.md](./notes-to-future-self.md).

## Waiting for the engine

- **The whole history of a run.** The run page shows data only at the latest
  opening of a step, and other people's data only once the run is complete. The
  inputs of a step disappear after the reader submits it. The engine will send
  one record for each submission. Then place each one at its opening in
  `src/lib/timeline.ts`.
- **More escalation strategies.** The engine can hand a step over and end it. It
  has no reminders, and cannot add people instead of replacing them.
- **Forced decisions.** The engine cannot yet approve a vote below its quorum or
  record a vote for someone on behalf of the starter (engine ADR-0041).
- **Votes for absent people.** An administrator can record a block or an
  abstention for someone in the engine, but not on the run page here.
- **Guest steps.** The design is accepted (engine ADR-0065), but the contract
  has no guest operations. Do not stub a guest path. The invitation secret
  arrives in the URL fragment, never in a path or query.
