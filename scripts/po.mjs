// Reads and writes the PO files that hold the UI text, and builds the catalogues from them.
// The English text is the msgid and each key is the msgctxt. Only the subset of PO that these
// files use is read: single or continued strings, and the fuzzy flag.

/**
 * @typedef {{ msgctxt?: string, msgid?: string, msgstr?: string, fuzzy?: boolean }} PoEntry
 */

/** @type {Record<string, string>} */
const UNESCAPES = { n: "\n", t: "\t", r: "\r", '"': '"', "\\": "\\" };

/** @param {string} text */
function unquote(text) {
  const body = text.trim();
  if (body.length < 2 || !body.startsWith('"') || !body.endsWith('"'))
    throw new Error(`malformed PO string: ${text}`);
  return body
    .slice(1, -1)
    .replace(/\\(.)/g, (match, c) => UNESCAPES[c] ?? match);
}

/**
 * The entries of a PO file. The header entry (empty msgid) is included; callers filter it out.
 * @param {string} text
 * @returns {PoEntry[]}
 */
export function parsePo(text) {
  /** @type {PoEntry[]} */
  const entries = [];
  /** @type {PoEntry | null} */
  let entry = null;
  /** @type {"msgctxt" | "msgid" | "msgstr" | null} */
  let field = null;

  const finish = () => {
    if (entry) entries.push(entry);
    entry = null;
    field = null;
  };

  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (line === "") {
      finish();
    } else if (line.startsWith("#~")) {
      // Obsolete entries are not used.
    } else if (line.startsWith("#,")) {
      if (entry && entry.msgstr !== undefined) finish();
      entry ??= {};
      if (/\bfuzzy\b/.test(line)) entry.fuzzy = true;
    } else if (line.startsWith("#")) {
      // Comments and previous-msgid lines carry nothing the build needs.
    } else {
      const keyword = /^(msgctxt|msgid|msgstr)\s+/.exec(line);
      if (keyword) {
        const name = /** @type {"msgctxt" | "msgid" | "msgstr"} */ (keyword[1]);
        if (name === "msgctxt" && entry && entry.msgstr !== undefined) finish();
        entry ??= {};
        field = name;
        entry[name] = unquote(line.slice(keyword[0].length));
      } else if (line.startsWith('"') && entry && field) {
        entry[field] = (entry[field] ?? "") + unquote(line);
      } else {
        throw new Error(`unexpected PO line: ${line}`);
      }
    }
  }
  finish();
  return entries;
}

/**
 * Writes a PO file. JSON string syntax is valid PO string syntax for these texts.
 * @param {string} comment lines already prefixed with #
 * @param {string | null} language
 * @param {{ msgctxt: string, msgid: string, msgstr: string }[]} entries
 */
export function serializePo(comment, language, entries) {
  const meta = [
    "Project-Id-Version: werkbank",
    ...(language ? [`Language: ${language}`] : []),
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
  ];
  const header = `msgid ""\nmsgstr ""\n${meta.map((m) => JSON.stringify(`${m}\n`)).join("\n")}`;
  const blocks = entries.map(
    (e) =>
      `msgctxt ${JSON.stringify(e.msgctxt)}\nmsgid ${JSON.stringify(e.msgid)}\nmsgstr ${JSON.stringify(e.msgstr)}`,
  );
  return `${comment}\n${header}\n\n${blocks.join("\n\n")}\n`;
}

const BANNER =
  "// Generated from src/lib/i18n/po/ by scripts/i18n.mjs. Edit the PO files, then run npm run i18n.\n";

/** @param {{ msgctxt: string, msgid: string }[]} template */
function renderEnglish(template) {
  const rows = template.map(
    (e) => `  ${JSON.stringify(e.msgctxt)}: ${JSON.stringify(e.msgid)},`,
  );
  return `${BANNER}\nexport const en = {\n${rows.join("\n")}\n} as const;\n\nexport type MessageKey = keyof typeof en;\n`;
}

/**
 * @param {{ msgctxt: string }[]} template
 * @param {Map<string, string>} german
 */
function renderGerman(template, german) {
  const rows = template.map(
    (e) =>
      `  ${JSON.stringify(e.msgctxt)}: ${JSON.stringify(german.get(e.msgctxt))},`,
  );
  return `${BANNER}\nimport type { MessageKey } from "./en";\n\nexport const de: Record<MessageKey, string> = {\n${rows.join("\n")}\n};\n`;
}

/**
 * The TypeScript for the English and German catalogues. Throws, listing every problem, when the
 * German file does not match the template: an unknown or missing key, a fuzzy entry, a changed
 * English text, or an empty translation.
 * @param {string} templateText
 * @param {string} germanText
 * @returns {{ en: string, de: string }}
 */
export function buildCatalogues(templateText, germanText) {
  const template = parsePo(templateText).filter((e) => e.msgid !== "");
  const translations = parsePo(germanText).filter((e) => e.msgid !== "");
  /** @type {string[]} */
  const problems = [];

  /** @type {Map<string, string>} */
  const english = new Map();
  for (const e of template) {
    if (e.msgctxt === undefined) problems.push("template entry without a key");
    else english.set(e.msgctxt, e.msgid ?? "");
  }

  /** @type {Map<string, string>} */
  const german = new Map();
  for (const e of translations) {
    const key = e.msgctxt ?? "(no key)";
    if (!english.has(key)) problems.push(`unknown key in de.po: ${key}`);
    else if (e.fuzzy) problems.push(`fuzzy, check and remove the flag: ${key}`);
    else if (e.msgid !== english.get(key))
      problems.push(`English text changed, run msgmerge: ${key}`);
    else if (!e.msgstr) problems.push(`no translation: ${key}`);
    german.set(key, e.msgstr ?? "");
  }
  for (const key of english.keys())
    if (!german.has(key)) problems.push(`missing translation: ${key}`);

  if (problems.length > 0)
    throw new Error(`PO files have problems:\n  ${problems.join("\n  ")}`);

  const entries = /** @type {{ msgctxt: string, msgid: string }[]} */ (
    template
  );
  return { en: renderEnglish(entries), de: renderGerman(entries, german) };
}
