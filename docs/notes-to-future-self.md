# Notes to future self

Open decisions and parked ideas. When a decision is made, remove it here and
record the result where it applies: a rule in [AGENTS.md](../AGENTS.md), or work
in [TODO.md](./TODO.md).

## Open decisions

1. **Local `$ref` in forms.** Forms that use `$defs` and local `$ref` are
   unsupported. Decide whether to widen the subset.
2. **Content-Security-Policy.** Decide the policy together with the reverse
   proxy, and whether SvelteKit adds the hash of its start script. See
   [deployment.md](./deployment.md).

## Parked

- **Screen reader.** Nobody has listened to Werkbank with a screen reader such
  as NVDA or Orca. `e2e/keyboard.e2e.ts` checks the keyboard, the focus, and the
  names and descriptions on the task page. Trigger: someone who has a screen
  reader. Fill in every kind of field, then have a submission refused.
- **Local helper.** A helper on `127.0.0.1` would hold the token and talk to a
  hosted engine (engine ADR-0063, reserved). `redirectToLogin()` would then need
  a mode that shows the helper's device-code page. Do not add a workaround for
  it before that.
