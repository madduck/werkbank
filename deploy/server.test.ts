import { type ChildProcess, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

let dir: string;
let server: ChildProcess;
let origin: string;

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "werkbank-"));
  const build = join(dir, "build");
  mkdirSync(join(build, "_app/immutable"), { recursive: true });
  writeFileSync(join(dir, "secret.txt"), "secret");
  writeFileSync(join(build, "index.html"), "<p>app</p>");
  writeFileSync(join(build, "_app/immutable/a.js"), "1;");

  server = spawn(process.execPath, ["deploy/server.mjs", build], {
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const port = await new Promise<string>((resolve, reject) => {
    server.stdout!.on("data", (data) => resolve(/\d+/.exec(String(data))![0]));
    server.on("exit", () => reject(new Error("The server stopped.")));
  });
  origin = `http://127.0.0.1:${port}`;
});

afterAll(() => {
  server.kill();
  rmSync(dir, { recursive: true });
});

test("serves a build file with a long cache lifetime", async () => {
  const response = await fetch(`${origin}/_app/immutable/a.js?x=1`);
  expect(await response.text()).toBe("1;");
  expect(response.headers.get("Content-Type")).toMatch("text/javascript");
  expect(response.headers.get("Cache-Control")).toMatch("immutable");
});

test.each(["/", "/runs/1", "/%2e%2e%2fsecret.txt", "/..%2fsecret.txt"])(
  "answers %s with the app",
  async (path) => {
    const response = await fetch(origin + path);
    expect(await response.text()).toBe("<p>app</p>");
    expect(response.headers.get("Cache-Control")).toBe("no-cache");
  },
);

test("answers 404 for a missing build file", async () => {
  const response = await fetch(`${origin}/_app/immutable/old.js`);
  expect(response.status).toBe(404);
});

test("refuses other methods", async () => {
  const response = await fetch(origin, { method: "POST" });
  expect(response.status).toBe(405);
});
