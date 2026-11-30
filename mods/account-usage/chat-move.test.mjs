import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chatCwd, prepareMove } from "./chat-move.mjs";

function withHome(run) {
  const home = mkdtempSync(join(tmpdir(), "chat-move-"));
  try {
    return run(home);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

function claudeChat(home) {
  const project = join(home, ".claude-personal", "projects", "-work-app");
  mkdirSync(join(project, "abc", "subagents"), { recursive: true });
  const file = join(project, "abc.jsonl");
  writeFileSync(file, `${JSON.stringify({ type: "mode" })}\n${JSON.stringify({ type: "user", cwd: "/work/app" })}\n`);
  writeFileSync(join(project, "abc", "subagents", "agent.jsonl"), "{}\n");
  return file;
}

test("reads the chat's folder from its first record that has one", () => withHome((home) => {
  const file = claudeChat(home);
  assert.equal(chatCwd(file), "/work/app");
}));

test("forks a Pi session straight into the target profile", () => withHome((home) => {
  const file = join(home, "session.jsonl");
  writeFileSync(file, `${JSON.stringify({ type: "session", cwd: "/work/pi" })}\n`);
  assert.deepEqual(prepareMove({ kind: "codex" }, file), { args: ["--fork", file], cwd: "/work/pi" });
}));

test("copies a Claude transcript and its folder into the target account, then forks it", () => withHome((home) => {
  const file = claudeChat(home);
  const configDir = join(home, ".claude-ttc");
  const move = prepareMove({ kind: "claude", configDir }, file);
  assert.deepEqual(move, { args: ["--resume", "abc", "--fork-session"], cwd: "/work/app" });
  assert.equal(readFileSync(join(configDir, "projects", "-work-app", "abc.jsonl"), "utf8"), readFileSync(file, "utf8"));
  assert.ok(existsSync(join(configDir, "projects", "-work-app", "abc", "subagents", "agent.jsonl")));
}));

test("does not copy a Claude chat onto itself", () => withHome((home) => {
  const file = claudeChat(home);
  const move = prepareMove({ kind: "claude", configDir: join(home, ".claude-personal") }, file);
  assert.deepEqual(move.args, ["--resume", "abc", "--fork-session"]);
}));

test("refuses a missing session file", () => {
  assert.throws(() => prepareMove({ kind: "codex" }, "/nowhere/session.jsonl"), /not found/);
});
