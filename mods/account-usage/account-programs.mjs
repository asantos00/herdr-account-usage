import * as nodeFs from "node:fs";
import { homedir } from "node:os";
import { join, normalize } from "node:path";

// Herdr's own "start an agent" menu lists every programs.json entry with a
// `run`. This keeps one entry per account there, so a new tab can start on any
// account without the command palette. It owns only `account-*` keys plus the
// `run` of the built-in Claude and Pi entries, which it points at the default
// accounts so plain new tabs are account-labelled too. Everything else in the
// file is left alone.
export const PROGRAM_PREFIX = "account-";
const ICONS = Object.freeze({ claude: "icons/claude.svg", codex: "icons/codex.svg" });
const DEFAULTS = Object.freeze({ claude: { program: "claude", dir: ".claude" }, codex: { program: "pi", dir: ".codex" } });

function launchRun(controlPath, profile) {
  return ["node", controlPath, "launch", profile.id];
}

function ownsRun(entry, controlPath) {
  return Array.isArray(entry?.run) && entry.run[1] === controlPath && entry.run[2] === "launch";
}

export function accountPrograms(current, profiles, controlPath, home = homedir()) {
  const programs = { ...(current?.programs ?? {}) };
  const defaults = {};
  for (const [kind, { program, dir }] of Object.entries(DEFAULTS)) {
    defaults[program] = profiles.find((profile) => profile.kind === kind && normalize(profile.configDir) === join(home, dir)) ?? null;
  }

  const wanted = {};
  for (const profile of profiles) {
    if (Object.values(defaults).includes(profile)) continue;
    wanted[`${PROGRAM_PREFIX}${profile.id}`] = { name: profile.label, icon: ICONS[profile.kind], run: launchRun(controlPath, profile) };
  }
  // Update in place so an unchanged account list rewrites nothing.
  for (const key of Object.keys(programs)) {
    if (key.startsWith(PROGRAM_PREFIX) && !wanted[key]) delete programs[key];
  }
  Object.assign(programs, wanted);

  for (const [program, profile] of Object.entries(defaults)) {
    if (profile) {
      programs[program] = { ...programs[program], run: launchRun(controlPath, profile) };
    } else if (ownsRun(programs[program], controlPath)) {
      const { run: _run, ...rest } = programs[program];
      if (Object.keys(rest).length) programs[program] = rest;
      else delete programs[program];
    }
  }
  return { ...current, programs };
}

export function syncPrograms(profiles, {
  controlPath,
  home = homedir(),
  fs = nodeFs,
  path = join(home, ".config", "herdr-app", "programs.json"),
} = {}) {
  let original = null;
  let current = {};
  try {
    original = fs.readFileSync(path, "utf8");
    current = JSON.parse(original);
  } catch (error) {
    // Never rewrite a programs.json we could not parse: it is the user's file.
    if (original !== null) throw new Error("programs.json is not valid JSON; leaving it unchanged.");
  }
  const next = `${JSON.stringify(accountPrograms(current, profiles, controlPath, home), null, 2)}\n`;
  if (next === original) return false;
  const temporary = `${path}.tmp-account-usage-${process.pid}`;
  fs.writeFileSync(temporary, next, { encoding: "utf8", mode: 0o644 });
  fs.renameSync(temporary, path);
  return true;
}
