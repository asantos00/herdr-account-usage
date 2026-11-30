import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accountPrograms, syncPrograms } from "./account-programs.mjs";

const CONTROL = "/app/mods/account-usage/account-control.mjs";
const PROFILES = [
  { id: "claude-default", kind: "claude", label: "Claude", configDir: "/h/.claude" },
  { id: "claude-personal", kind: "claude", label: "Claude Personal", configDir: "/h/.claude-personal" },
  { id: "codex-default", kind: "codex", label: "Codex", configDir: "/h/.codex" },
  { id: "codex-company", kind: "codex", label: "Codex Company", configDir: "/h/.codex-company" },
];

test("adds one menu entry per non-default account", () => {
  const { programs } = accountPrograms({}, PROFILES, CONTROL, "/h");
  assert.deepEqual(programs["account-claude-personal"], {
    name: "Claude Personal", icon: "icons/claude.svg", run: ["node", CONTROL, "launch", "claude-personal"],
  });
  assert.deepEqual(programs["account-codex-company"].run, ["node", CONTROL, "launch", "codex-company"]);
  assert.equal(programs["account-claude-default"], undefined);
});

test("points the built-in Claude and Pi entries at the default accounts", () => {
  const { programs } = accountPrograms({ programs: { pi: { tile: "#000" } } }, PROFILES, CONTROL, "/h");
  assert.deepEqual(programs.claude, { run: ["node", CONTROL, "launch", "claude-default"] });
  assert.deepEqual(programs.pi, { tile: "#000", run: ["node", CONTROL, "launch", "codex-default"] });
});

test("keeps other entries and drops stale account entries", () => {
  const current = { shells: ["xonsh"], programs: {
    lazygit: { name: "Git" },
    "account-gone": { name: "Gone", run: ["node", CONTROL, "launch", "gone"] },
  } };
  const next = accountPrograms(current, PROFILES, CONTROL, "/h");
  assert.deepEqual(next.shells, ["xonsh"]);
  assert.deepEqual(next.programs.lazygit, { name: "Git" });
  assert.equal(next.programs["account-gone"], undefined);
});

test("releases a built-in entry when its default account disappears, but never one it does not own", () => {
  const current = { programs: {
    claude: { run: ["node", CONTROL, "launch", "claude-default"] },
    pi: { name: "My Pi", run: ["my-pi"] },
  } };
  const { programs } = accountPrograms(current, [], CONTROL, "/h");
  assert.equal(programs.claude, undefined);
  assert.deepEqual(programs.pi, { name: "My Pi", run: ["my-pi"] });
});

test("writes programs.json only when it changes, and refuses to touch invalid JSON", () => {
  const home = mkdtempSync(join(tmpdir(), "account-programs-"));
  try {
    const path = join(home, "programs.json");
    assert.equal(syncPrograms(PROFILES, { controlPath: CONTROL, home: "/h", path }), true);
    assert.equal(syncPrograms(PROFILES, { controlPath: CONTROL, home: "/h", path }), false);
    assert.ok(JSON.parse(readFileSync(path, "utf8")).programs["account-codex-company"]);
    writeFileSync(path, "{ broken");
    assert.throws(() => syncPrograms(PROFILES, { controlPath: CONTROL, home: "/h", path }), /not valid JSON/);
    assert.equal(readFileSync(path, "utf8"), "{ broken");
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
