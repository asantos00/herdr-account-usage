import test from "node:test";
import assert from "node:assert/strict";
import { paneBadge, sessionRoute } from "./session-route.mjs";

test("reads the immutable billing route written for a session", () => {
  assert.deepEqual(sessionRoute({ "herdr.billing.route": "subscription" }), { id: "subscription", label: "Subscription" });
  assert.deepEqual(sessionRoute({ "herdr.billing.route": "api" }), { id: "api", label: "API" });
});

test("ignores absent or untrusted route labels", () => {
  assert.equal(sessionRoute({}), null);
  assert.equal(sessionRoute({ "herdr.billing.route": "free money" }), null);
});

test("names the account next to the billing route", () => {
  assert.deepEqual(paneBadge({ "herdr.account.label": "Claude Personal", "herdr.billing.route": "subscription" }), {
    text: "Claude Personal · Subscription", tooltip: "Account: Claude Personal · Billing route: Subscription · Click to switch account", route: "subscription",
  });
});

test("shows the account alone when there is no billing route, and nothing when neither is known", () => {
  assert.equal(paneBadge({ "herdr.account.label": "Codex Company" }).text, "Codex Company");
  assert.equal(paneBadge({ "herdr.billing.route": "api" }).text, "API");
  assert.equal(paneBadge({}), null);
});

test("offers a Pi chat on the shared login a way to pick an account", () => {
  assert.equal(paneBadge({ "herdr.pi.session": "/s.jsonl" }).text, "Shared login");
  assert.equal(paneBadge({}), null);
});
