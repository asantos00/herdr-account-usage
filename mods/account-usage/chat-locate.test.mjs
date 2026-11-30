import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { descendants, locateChat } from "./chat-locate.mjs";

test("walks every process under the terminal's own", () => {
  const ps = " 10 1\n 11 10\n 12 11\n 20 1\n 13 10\n";
  assert.deepEqual(descendants(ps, 10), [10, 11, 13, 12]);
});

test("reads a Pi chat from its label", () => {
  assert.deepEqual(locateChat({ labels: { "herdr.pi.session": "/s.jsonl", "herdr.account.id": "codex-a" } }), { kind: "codex", file: "/s.jsonl", accountId: "codex-a" });
});

test("finds a running Claude chat from its session file, without labels", () => {
  const home = mkdtempSync(join(tmpdir(), "chat-locate-"));
  try {
    const configDir = join(home, ".claude-ttc");
    mkdirSync(join(configDir, "sessions"), { recursive: true });
    mkdirSync(join(configDir, "projects", "-work"), { recursive: true });
    writeFileSync(join(configDir, "sessions", "42.json"), JSON.stringify({ pid: 42, sessionId: "abc" }));
    writeFileSync(join(configDir, "projects", "-work", "abc.jsonl"), "{}\n");
    const profiles = [{ id: "claude-other", kind: "claude", configDir: join(home, ".claude") }, { id: "claude-ttc", kind: "claude", configDir }];
    assert.deepEqual(locateChat({ pids: [41, 42], profiles }), { kind: "claude", file: join(configDir, "projects", "-work", "abc.jsonl"), accountId: "claude-ttc" });
    assert.equal(locateChat({ pids: [7], profiles }), null);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
