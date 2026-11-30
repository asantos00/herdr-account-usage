// Picks the account a pane's chat runs on. Opened from the account badge in a
// pane's bar with props { pane, terminal }. Choosing another account continues
// the chat there in the same pane; the old account keeps its copy.

import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, checking, closeOverlay, exec, props, run, theme } from "herdr";

function control() {
  return `${appHome()}/mods/account-usage/account-control.mjs`;
}

export default class AccountSwitch extends View {
  init(_props, cx) {
    this.loading = true;
    this.chat = null;
    this.accounts = [];
    this.error = null;
    this.handle = cx.focus_handle();
    if (checking()) return;
    cx.spawn(async (cx) => {
      try {
        const [list, found] = await Promise.all([
          exec("node", [control(), "list"]),
          exec("node", [control(), "chat", props().terminal]),
        ]);
        this.accounts = JSON.parse(list.stdout).accounts ?? [];
        this.chat = JSON.parse(found.stdout).chat ?? null;
      } catch {
        this.error = "Could not read this pane's chat.";
      }
      this.loading = false;
      cx.notify();
    });
  }

  close() {
    closeOverlay(props().overlay);
  }

  choose(account) {
    const { pane } = props();
    this.close();
    run("pane.split", { direction: "right", pane, argv: ["node", control(), "move", account.id, this.chat.file] });
    run("pane.close", { pane });
  }

  row(t, account) {
    const current = account.id === this.chat.accountId;
    return h_flex().id(`switch-${account.id}`).h(40).px(10).gap(9).items_center().rounded(7)
      .when(!current, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)).on_click(() => this.choose(account)))
      .child(div().size(9).flex_none().rounded_full().bg(account.color || t.muted))
      .child(v_flex().flex_1().min_w(0)
        .child(div().text_size(12.5).font_medium().text_color(t.foreground).child(account.label))
        .when(Boolean(account.email), (el) => el.child(div().truncate().text_size(10.5).text_color(t.dim).child(account.email))))
      .when(current, (el) => el.child(div().text_size(10.5).text_color(t.done).child("Current")));
  }

  render() {
    const t = theme();
    const choices = this.chat ? this.accounts.filter((account) => account.kind === this.chat.kind) : [];
    const note = this.loading ? "Finding this pane's chat…"
      : this.error ?? (!this.chat ? "No Claude or Pi chat found in this pane." : null);
    return v_flex().id("account-switch").track_focus(this.handle).size_full().p(10).gap(4).bg(t.popover)
      .on_key_down((e, cx) => {
        if (e.key !== "escape") return;
        cx.stop_propagation();
        this.close();
      })
      .child(div().px(10).pb(4).text_size(11).font_semibold().text_color(t.dim).child("Account for this chat"))
      .when(Boolean(note), (el) => el.child(div().px(10).py(8).text_size(12).text_color(t.muted).child(note)))
      .when(!note, (el) => el.children(choices.map((account) => this.row(t, account))));
  }
}
