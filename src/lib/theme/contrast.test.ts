import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../app.css", import.meta.url), "utf8");

/** The colours of a theme, from its block in app.css. */
function colours(theme: string): Record<string, string> {
  const block = css.split(`[data-theme="${theme}"] {`)[1].split("}")[0];
  return Object.fromEntries(
    [...block.matchAll(/--(\w+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]]),
  );
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

describe.each(["dark", "midnight", "light"])("the %s theme", (theme) => {
  const c = colours(theme);

  it.each(["fg", "muted", "accent", "danger"])(
    "has readable %s text on the page",
    (name) => {
      expect(contrast(c[name], c.surface)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(["control", "done"])("shows %s borders", (name) => {
    expect(contrast(c[name], c.surface)).toBeGreaterThanOrEqual(3);
  });
});
