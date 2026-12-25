// Writes src/lib/i18n/en.ts and de.ts from the PO files in locales/. Run: npm run i18n
import { readFileSync, writeFileSync } from "node:fs";
import { buildCatalogues } from "./po.mjs";

const po = new URL("../locales/", import.meta.url);
const out = new URL("../src/lib/i18n/", import.meta.url);

const { en, de } = buildCatalogues(
  readFileSync(new URL("werkbank.pot", po), "utf8"),
  readFileSync(new URL("de.po", po), "utf8"),
);
writeFileSync(new URL("en.ts", out), en);
writeFileSync(new URL("de.ts", out), de);
