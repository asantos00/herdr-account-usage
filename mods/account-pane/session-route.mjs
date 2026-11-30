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
  if (!route && !account) return null;
  const text = [account, route?.label].filter(Boolean).join(" · ");
  const tooltip = [account && `Account: ${account}`, route && `Billing route: ${route.label}`].filter(Boolean).join(" · ");
  return { text, tooltip, route: route?.id ?? null };
}
