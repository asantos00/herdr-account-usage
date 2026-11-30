import * as nodeFs from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// Pi owns each profile's auth.json: only Pi's own /login and token refreshes
// write subscription credentials there, so a login lasts for every tab of that
// account and other accounts keep theirs. The launcher never copies OAuth
// credentials in, because OpenAI refresh tokens are single-use: two holders of
// one token race to refresh it and whichever loses is logged out.
const PRIVATE_ENTRIES = new Set(["auth.json", "auth-backups", "sessions"]);

function readJson(fs, path) {
  try {
    const value = JSON.parse(fs.readFileSync(path, "utf8"));
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

function seedAuth(fs, sharedAuthPath, targetAuthPath) {
  let stat;
  try {
    stat = fs.lstatSync(targetAuthPath);
  } catch {}
  if (stat?.isFile()) return;
  // A symlinked auth.json would make every account share one login.
  if (stat) fs.rmSync(targetAuthPath);
  const keys = Object.fromEntries(Object.entries(readJson(fs, sharedAuthPath)).filter(([, credential]) => credential?.type !== "oauth"));
  fs.writeFileSync(targetAuthPath, `${JSON.stringify(keys, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
}

export function prepareCodexPiProfile(profile, {
  home = homedir(),
  fs = nodeFs,
  baseAgentDir = join(home, ".pi", "agent"),
  profilesRoot = join(home, ".pi", "account-profiles"),
} = {}) {
  if (profile?.kind !== "codex" || !profile.id || !profile.configDir) throw new Error("A complete Codex profile is required.");

  const target = join(profilesRoot, profile.id);
  fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  fs.mkdirSync(join(target, "auth-backups"), { recursive: true, mode: 0o700 });
  fs.mkdirSync(join(target, "sessions"), { recursive: true, mode: 0o700 });

  for (const entry of fs.readdirSync(baseAgentDir, { withFileTypes: true })) {
    if (PRIVATE_ENTRIES.has(entry.name)) continue;
    const destination = join(target, entry.name);
    if (!fs.existsSync(destination)) fs.symlinkSync(join(baseAgentDir, entry.name), destination, entry.isDirectory() ? "dir" : "file");
  }

  seedAuth(fs, join(baseAgentDir, "auth.json"), join(target, "auth.json"));
  return target;
}
