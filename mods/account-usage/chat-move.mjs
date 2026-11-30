import * as nodeFs from "node:fs";
import { basename, dirname, join, normalize } from "node:path";

const HEAD_BYTES = 256 * 1024;

// The folder a chat ran in, from the first record that names one. Claude and
// Pi both record it near the top of the file.
export function chatCwd(file, fs = nodeFs) {
  const handle = fs.openSync(file, "r");
  try {
    const buffer = Buffer.alloc(HEAD_BYTES);
    const read = fs.readSync(handle, buffer, 0, HEAD_BYTES, 0);
    for (const line of buffer.subarray(0, read).toString("utf8").split("\n")) {
      try {
        const cwd = JSON.parse(line)?.cwd;
        if (typeof cwd === "string" && cwd) return cwd;
      } catch {}
    }
  } finally {
    fs.closeSync(handle);
  }
  return null;
}

// How to continue a chat on another account. Pi forks the session file
// straight into the new profile. Claude only resumes chats from its own config
// dir, so the transcript and its folder of subagents and tool results are
// copied into the target account first, then forked so the copies never share
// a session id.
export function prepareMove(profile, file, { fs = nodeFs } = {}) {
  if (!file || !fs.existsSync(file)) throw new Error("The chat's session file was not found.");
  const cwd = chatCwd(file, fs);
  if (profile.kind === "codex") return { args: ["--fork", file], cwd };
  if (profile.kind !== "claude") throw new Error(`Chats cannot move to ${profile.kind} accounts.`);
  if (!file.endsWith(".jsonl")) throw new Error("A Claude transcript (.jsonl) is required.");

  const id = basename(file, ".jsonl");
  const target = join(profile.configDir, "projects", basename(dirname(file)));
  if (normalize(target) !== normalize(dirname(file))) {
    fs.mkdirSync(target, { recursive: true, mode: 0o700 });
    fs.copyFileSync(file, join(target, `${id}.jsonl`));
    const extras = join(dirname(file), id);
    if (fs.existsSync(extras)) fs.cpSync(extras, join(target, id), { recursive: true });
  }
  return { args: ["--resume", id, "--fork-session"], cwd };
}
