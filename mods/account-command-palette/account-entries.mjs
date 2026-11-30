export function accountEntries(accounts = []) {
  return accounts
    .filter((account) => account?.id && account?.label)
    .map((account) => ({
      name: `account.${account.id}`,
      args: {},
      group: "Agent",
      title: `New chat: ${account.label}`,
      words: ["new", "tab", "session", "account", account.kind, account.email].filter(Boolean).join(" "),
      profileId: account.id,
    }));
}

// The chat in a terminal, from the labels its session reports: Pi labels its
// session file, the Claude SessionStart hook its transcript.
export function chatOf(labels) {
  const accountId = labels?.["herdr.account.id"] ?? null;
  const pi = labels?.["herdr.pi.session"];
  if (typeof pi === "string" && pi) return { kind: "codex", file: pi, accountId };
  const claude = labels?.["herdr.claude.session"];
  if (typeof claude === "string" && claude) return { kind: "claude", file: claude, accountId };
  return null;
}

// "Switch this chat to …" for every other account of the chat's kind.
export function switchEntries(accounts = [], chat = null) {
  if (!chat) return [];
  return accounts
    .filter((account) => account?.id && account?.label && account.kind === chat.kind && account.id !== chat.accountId)
    .map((account) => ({
      name: `account.switch.${account.id}`,
      args: {},
      group: "Agent",
      title: `Switch this chat to ${account.label}`,
      words: ["move", "change", "account", "subscription", "login", "limit", "continue", account.email].filter(Boolean).join(" "),
      switchTo: account.id,
    }));
}
