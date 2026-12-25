# Notes to future self

Open decisions and parked ideas. When a decision is made, remove it here and
record the result where it applies: a rule in [AGENTS.md](../AGENTS.md), or work
in [TODO.md](./TODO.md).

## Open decisions

1. **Local `$ref` in forms.** Forms that use `$defs` and local `$ref` are
   unsupported. Decide whether to widen the subset.
2. **Repository location.** Engine ADR-0026 and ADR-0033 describe the Svelte
   application as part of the product. Decide whether Werkbank moves into the
   engine's repository, for example as `ui/`, or stays separate.
3. **Content-Security-Policy.** Decide the policy together with the reverse
   proxy, and whether Svelte's runtime styles need `'unsafe-inline'` or nonces.
   See [deployment.md](./deployment.md).

## Parked

- **Local helper.** A helper on `127.0.0.1` would hold the token and talk to a
  hosted engine (engine ADR-0063, reserved). `redirectToLogin()` would then need
  a mode that shows the helper's device-code page. Do not add a workaround for
  it before that.
