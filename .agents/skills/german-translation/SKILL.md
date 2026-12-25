---
name: german-translation
description:
  Write or review German UI text for Werkbank in locales/de.po. Use when adding
  or changing a German msgstr, when a German string addresses the user, or when
  checking German capitalisation of Du-forms.
---

# German translation

The German catalogue is `locales/de.po`. The English source is
`locales/werkbank.pot`. Never edit `src/lib/i18n/en.ts` or `de.ts` by hand.

## Address form

- Address the reader as **Du**, with a capital D. The catalogue header says so.
- Capitalise every informal pronoun and possessive that refers to the reader:
  `Du`, `Dich`, `Dir`, `Dein`, `Deine`, `Deinem`, `Deinen`, `Deiner`, `Deines`.
  Examples: "für Dich", "in Deinem Konto", "Dein Zugriff".
- Never write `dich`, `dir`, `dein…` in lowercase in a msgstr.
- Do not use Sie or Ihr forms.

## Terms

Keep these words fixed (from the catalogue header):

- Lauf: run
- Aufgabe: task
- Schritt: step
- Prozess: process

## Placeholders and quotes

- Placeholders are `{name}` and must match the msgid exactly.
- Use „German quotes“ in running text.
- Write umlauts as UTF-8 characters, not escapes.

## Workflow

1. Edit the msgstr in `locales/de.po`. Keep the msgctxt and msgid unchanged.
2. Run `npm run i18n`. This regenerates `en.ts` and `de.ts`.
3. Check for lowercase Du-forms:

   ```sh
   rg -n '\b(dich|dir|dein\w*)\b' locales/de.po
   ```

   No output is the expected result.

4. Run `npm test`. Commit the `.po` file and the two regenerated `.ts` files in
   one commit.
