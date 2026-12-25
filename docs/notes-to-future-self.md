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

3. **Border contrast.** The borders of inputs and buttons have about 1.5:1
   against the page in every theme. WCAG 2.2 (1.4.11) asks for 3:1 where only
   the border shows that something is a control. Decide on a darker colour for
   controls, separate from the one for dividing lines.

## Parked

- **Local helper.** A helper on `127.0.0.1` would hold the token and talk to a
  hosted engine (engine ADR-0063, reserved). `redirectToLogin()` would then need
  a mode that shows the helper's device-code page. Do not add a workaround for
  it before that.
