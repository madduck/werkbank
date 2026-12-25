// Writes src/lib/i18n/en.ts and de.ts from the PO files in locales/. Run: npm run i18n
// With --check, writes nothing and fails if the files are out of date (the pre-commit hook).
import { readFileSync, writeFileSync } from "node:fs";
import { buildCatalogues } from "./po.mjs";

const po = new URL("../locales/", import.meta.url);
const out = new URL("../src/lib/i18n/", import.meta.url);

const { en, de } = buildCatalogues(
  readFileSync(new URL("werkbank.pot", po), "utf8"),
  readFileSync(new URL("de.po", po), "utf8"),
);
const files = { "en.ts": en, "de.ts": de };
if (process.argv.includes("--check")) {
  const stale = Object.keys(files).filter(
    (name) => readFileSync(new URL(name, out), "utf8") !== files[name],
  );
  if (stale.length) {
    console.error(
      `${stale.join(", ")} out of date. Run "npm run i18n", then git add src/lib/i18n/ and commit again.`,
    );
    process.exit(1);
  }
} else {
  for (const [name, text] of Object.entries(files))
    writeFileSync(new URL(name, out), text);
}
