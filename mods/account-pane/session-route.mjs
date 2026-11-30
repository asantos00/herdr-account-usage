const ROUTES = Object.freeze({
  subscription: Object.freeze({ id: "subscription", label: "Subscription" }),
  api: Object.freeze({ id: "api", label: "API" }),
});

export function sessionRoute(labels) {
  const route = labels?.["herdr.billing.route"];
  return typeof route === "string" ? ROUTES[route] ?? null : null;
}

// Which account a pane runs on, as the launcher or the Claude SessionStart hook
// labelled it, joined with its billing route: "Claude Personal · Subscription".
export function paneBadge(labels) {
  const route = sessionRoute(labels);
  const name = labels?.["herdr.account.label"];
  const account = typeof name === "string" && name.trim() ? name.trim() : null;
  if (!route && !account) {
    // A Pi chat started outside the launcher runs on the shared login.
    if (!labels?.["herdr.pi.session"]) return null;
    return { text: "Shared login", tooltip: "Not on an account. Click to pick one.", route: null };
  }
  const text = [account, route?.label].filter(Boolean).join(" · ");
  const tooltip = [account && `Account: ${account}`, route && `Billing route: ${route.label}`, "Click to switch account"].filter(Boolean).join(" · ");
  return { text, tooltip, route: route?.id ?? null };
}
