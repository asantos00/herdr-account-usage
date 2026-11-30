import test from "node:test";
import assert from "node:assert/strict";
import { lstatSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepareCodexPiProfile } from "./codex-pi-profile.mjs";

function token(exp = 2_000_000_000) {
  return `x.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.y`;
}

function fixture() {
  const home = mkdtempSync(join(tmpdir(), "codex-pi-profile-"));
  const baseAgentDir = join(home, ".pi", "agent");
  const configDir = join(home, ".codex-company");
  mkdirSync(join(baseAgentDir, "skills"), { recursive: true });
  mkdirSync(configDir, { recursive: true });
  writeFileSync(join(baseAgentDir, "settings.json"), "{}\n");
  writeFileSync(join(baseAgentDir, "auth.json"), JSON.stringify({
    anthropic: { type: "api_key", key: "shared" },
    "openai-codex": { type: "oauth", access: "personal", refresh: "personal-refresh", expires: 9_999_999_999_999, accountId: "personal-account" },
  }));
  writeFileSync(join(configDir, "auth.json"), JSON.stringify({ tokens: {
    access_token: token(), refresh_token: "codex-refresh", account_id: "company-account",
  } }));
  return { home, baseAgentDir, configDir };
}

function readAuth(target) {
  return JSON.parse(readFileSync(join(target, "auth.json"), "utf8"));
}

test("creates a Pi profile that shares resources and API keys but not subscription logins", () => {
  const value = fixture();
  try {
    const target = prepareCodexPiProfile({ id: "codex-company", kind: "codex", configDir: value.configDir }, value);
    assert.equal(realpathSync(join(target, "settings.json")), realpathSync(join(value.baseAgentDir, "settings.json")));
    assert.equal(realpathSync(join(target, "skills")), realpathSync(join(value.baseAgentDir, "skills")));
    assert.ok(lstatSync(join(target, "auth.json")).isFile());
    assert.deepEqual(readAuth(target), { anthropic: { type: "api_key", key: "shared" } });
  } finally {
    rmSync(value.home, { recursive: true, force: true });
  }
});

test("never overwrites a Pi login, even an expired one", () => {
  const value = fixture();
  try {
    const profile = { id: "codex-company", kind: "codex", configDir: value.configDir };
    const target = prepareCodexPiProfile(profile, value);
    const login = { "openai-codex": { type: "oauth", access: "pi-login", refresh: "pi-refresh", expires: 1_000, accountId: "other-account" } };
    writeFileSync(join(target, "auth.json"), JSON.stringify(login));
    prepareCodexPiProfile(profile, value);
    assert.deepEqual(readAuth(target), login);
  } finally {
    rmSync(value.home, { recursive: true, force: true });
  }
});

test("keeps each account's Pi login separate", () => {
  const value = fixture();
  try {
    const company = prepareCodexPiProfile({ id: "codex-company", kind: "codex", configDir: value.configDir }, value);
    const personal = prepareCodexPiProfile({ id: "codex-personal", kind: "codex", configDir: value.configDir }, value);
    writeFileSync(join(company, "auth.json"), JSON.stringify({ "openai-codex": { type: "oauth", access: "company-login" } }));
    assert.equal(readAuth(personal)["openai-codex"], undefined);
  } finally {
    rmSync(value.home, { recursive: true, force: true });
  }
});

test("replaces a symlinked auth.json with a private one", () => {
  const value = fixture();
  try {
    const target = join(value.home, ".pi", "account-profiles", "codex-company");
    mkdirSync(target, { recursive: true });
    symlinkSync(join(value.baseAgentDir, "auth.json"), join(target, "auth.json"));
    prepareCodexPiProfile({ id: "codex-company", kind: "codex", configDir: value.configDir }, value);
    assert.ok(lstatSync(join(target, "auth.json")).isFile());
    assert.equal(readAuth(target)["openai-codex"], undefined);
    assert.equal(JSON.parse(readFileSync(join(value.baseAgentDir, "auth.json"), "utf8"))["openai-codex"].access, "personal");
  } finally {
    rmSync(value.home, { recursive: true, force: true });
  }
});
