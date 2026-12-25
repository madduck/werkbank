// Rewrites the pre-commit hook that the pre-commit package writes, so it finds the package by a
// relative path. Git runs hooks from the worktree root, so each checkout uses its own node_modules.
// Runs as the root postinstall, after the package has written its hook.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

let hook;
try {
  hook = execFileSync("git", ["rev-parse", "--git-path", "hooks/pre-commit"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
} catch {
  process.exit(0); // not a git checkout (e.g. a tarball), so there is no hook to fix
}
if (existsSync(hook)) {
  writeFileSync(
    hook,
    [
      "#!/usr/bin/env bash",
      "unset GIT_LITERAL_PATHSPECS",
      "HOOK='node_modules/pre-commit/hook'",
      'if [ ! -f "$HOOK" ]; then',
      "  exit 0",
      "fi",
      'exec bash "$HOOK" "$@"',
      "",
    ].join("\n"),
  );
}
