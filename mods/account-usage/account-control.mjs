import { spawnSync } from "node:child_process";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { accountTerminalLabels, colorAccountProfiles } from "./account-colors.mjs";
import { billingRoute } from "./billing-route.mjs";
import { identityForAccount } from "./account-identity.mjs";
import { discoverAccountProfiles, launchArgv, resolveProfile } from "./account-profiles.mjs";
import { inspectAuthMode, serializeSettings, switchAuthMode } from "./claude-auth.mjs";
import { prepareCodexPiProfile } from "./codex-pi-profile.mjs";
import { prepareMove } from "./chat-move.mjs";
import { descendants, locateChat } from "./chat-locate.mjs";
import { syncPrograms } from "./account-programs.mjs";

function switchClaudeAuth(profile, targetMode) {
  if (profile.kind !== "claude") throw new Error("Billing mode is only available for Claude profiles.");
  const path = join(profile.configDir, "settings.json");
  const original = readFileSync(path, "utf8");
  const result = switchAuthMode(JSON.parse(original), targetMode);
  if (result.changed) {
    const temporary = `${path}.tmp-account-usage-${process.pid}`;
    writeFileSync(temporary, serializeSettings(result.settings, original), { encoding: "utf8", mode: 0o600 });
    renameSync(temporary, path);
  }
  return inspectAuthMode(result.settings).mode;
}

function labelTerminal(profile) {
  const terminal = process.env.HC_TERMINAL_ID;
  if (!terminal) return;
  const labels = { ...accountTerminalLabels(profile), "herdr.billing.route": billingRoute(profile) };
  for (const [key, value] of Object.entries(labels)) {
    if (value) spawnSync("hc", ["label", terminal, `${key}=${value}`], { stdio: "ignore" });
  }
}

function launch(profile, args, cwd) {
  labelTerminal(profile);
  const piAgentDir = profile.kind === "codex" ? prepareCodexPiProfile(profile) : undefined;
  const [command, ...argv] = launchArgv(profile, { piAgentDir, args });
  const result = spawnSync(command, argv, { env: process.env, stdio: "inherit", ...(cwd ? { cwd } : {}) });
  if (result.error) throw result.error;
  if (result.signal) {
    process.kill(process.pid, result.signal);
    return;
  }
  process.exitCode = result.status ?? 1;
}

function main() {
  const [action, id, value, ...rest] = process.argv.slice(2);
  const profiles = colorAccountProfiles(discoverAccountProfiles());
  if (action === "list") {
    const accounts = profiles.map((profile) => {
      const identity = identityForAccount(profile);
      return { id: profile.id, kind: profile.kind, label: profile.label, email: identity.email, color: profile.color };
    });
    process.stdout.write(JSON.stringify({ accounts }));
    return;
  }
  if (action === "chat") {
    // The chat running in a Herdr terminal, so its account can be switched.
    const found = JSON.parse(spawnSync("hc", ["get", id], { encoding: "utf8" }).stdout || "{}");
    const terminal = found.terminal ?? found;
    const ps = spawnSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" }).stdout ?? "";
    const chat = terminal.pid ? locateChat({ labels: terminal.labels ?? {}, pids: descendants(ps, terminal.pid), profiles }) : null;
    process.stdout.write(JSON.stringify({ chat }));
    return;
  }
  if (action === "sync-programs") {
    const changed = syncPrograms(profiles, { controlPath: fileURLToPath(import.meta.url) });
    process.stdout.write(JSON.stringify({ changed }));
    return;
  }
  const profile = resolveProfile(profiles, id);
  if (action === "launch") return launch(profile, [value, ...rest].filter((arg) => arg !== undefined));
  if (action === "move") {
    const { args, cwd } = prepareMove(profile, value);
    return launch(profile, args, cwd);
  }
  if (action === "switch-auth") {
    const mode = switchClaudeAuth(profile, value);
    process.stdout.write(JSON.stringify({ id: profile.id, mode }));
    return;
  }
  throw new Error(`Unknown action: ${action || "(missing)"}`);
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
