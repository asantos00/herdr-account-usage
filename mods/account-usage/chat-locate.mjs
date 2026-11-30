import * as nodeFs from "node:fs";
import { join, normalize } from "node:path";

// Every process under `root`, from `ps -A -o pid=,ppid=` output.
export function descendants(psOutput, root) {
  const children = new Map();
  for (const line of psOutput.split("\n")) {
    const [pid, ppid] = line.trim().split(/\s+/).map(Number);
    if (!pid || !Number.isFinite(ppid)) continue;
    if (!children.has(ppid)) children.set(ppid, []);
    children.get(ppid).push(pid);
  }
  const found = [];
  const queue = [Number(root)];
  while (queue.length) {
    const pid = queue.shift();
    found.push(pid);
    queue.push(...(children.get(pid) ?? []));
  }
  return found;
}

// The chat a terminal is running. Pi labels its session file. Claude writes
// <config>/sessions/<pid>.json with its session id, which finds the transcript
// even for chats started before the SessionStart hook labelled them.
export function locateChat({ labels = {}, pids = [], profiles = [], fs = nodeFs }) {
  const accountId = labels["herdr.account.id"] ?? null;
  const pi = labels["herdr.pi.session"];
  if (typeof pi === "string" && pi) return { kind: "codex", file: pi, accountId };

  for (const profile of profiles.filter((candidate) => candidate.kind === "claude")) {
    for (const pid of pids) {
      let session;
      try {
        session = JSON.parse(fs.readFileSync(join(profile.configDir, "sessions", `${pid}.json`), "utf8"));
      } catch {
        continue;
      }
      if (!session?.sessionId) continue;
      const projects = join(profile.configDir, "projects");
      let folders = [];
      try {
        folders = fs.readdirSync(projects);
      } catch {}
      for (const folder of folders) {
        const file = join(projects, folder, `${session.sessionId}.jsonl`);
        if (fs.existsSync(file)) return { kind: "claude", file, accountId: profile.id };
      }
    }
  }

  const claude = labels["herdr.claude.session"];
  if (typeof claude === "string" && claude) {
    const owner = profiles.find((profile) => normalize(claude).startsWith(`${normalize(profile.configDir)}/`));
    return { kind: "claude", file: claude, accountId: owner?.id ?? accountId };
  }
  return null;
}
