// Checkout recovery — the owner's request (orq_r1yqgmxglt, conversion-check
// step 8 "挽回"): a checkout the buyer let expire may be reminded once, but
// only when every fact is stored and still true on its pay_orders row.
// Aggregate click counts are never proof of who abandoned a checkout, so this
// reads saved rows only: each carries the plan/price offered, started-at,
// expiry and the buyer's explicit opt-in, written when the checkout started.
//
// SHIPPING STATE: reminders are disabled. The job runs only when the deploy
// sets CHECKOUT_REMINDER_ENABLED=1 AND an outbound email endpoint
// (CHECKOUT_REMINDER_EMAIL_URL); neither is set in wrangler.toml and no cron
// trigger is registered, so nothing runs today — and nothing can run against
// the historical totals, because rows written before this feature carry no
// expires_at and no consent, and can never qualify. The owner turns it on
// with those two settings once a qualifying checkout actually exists.
//
// The email's optional link back to pricing uses NEXT_PUBLIC_SITE_URL, which
// is recorded in [env.production.vars] only: the preview (and this dev Worker,
// deployed with --env preview) never builds or redirects to the owner's
// domain, so there the email simply omits the link.

function reminderEmail(row, env) {
  const site = String(env?.NEXT_PUBLIC_SITE_URL || "").replace(/\/+$/, "");
  const amount = `$${(Number(row.amount_cents) / 100).toFixed(2)}`;
  const what = row.period === "once"
    ? `the ${row.tier_id} credit pack (${amount})`
    : `the ${row.tier_id} ${row.period === "yearly" ? "yearly" : "monthly"} plan (first charge ${amount})`;
  return {
    subject: "Your AI Clipping checkout expired — one reminder, as you asked",
    text: [
      `You started a checkout for ${what} on AI Clipping and it expired unfinished after 30 minutes. Nothing was charged.`,
      site
        ? `If you still want it, you can start a fresh checkout any time at ${site}/pricing/.`
        : "If you still want it, you can start a fresh checkout any time on our pricing page.",
      "You agreed to exactly one reminder about this checkout: this is it, and we will not send another.",
    ].join("\n\n"),
  };
}

/**
 * Sends at most one reminder per qualifying checkout. Returns a report; with
 * the gate off it changes nothing. `now` and `send` exist for tests.
 */
export async function runCheckoutReminders(env, db, { now = new Date(), send = null } = {}) {
  const off = { enabled: false, eligible: 0, sent: 0, failed: 0 };
  if (String(env?.CHECKOUT_REMINDER_ENABLED ?? "") !== "1") return off;
  const endpoint = String(env?.CHECKOUT_REMINDER_EMAIL_URL ?? "");
  if (!db || !endpoint) return { ...off, reason: db ? "no_endpoint" : "no_db" };

  const nowIso = now.toISOString();
  // Recoverable only when ALL of these are stored and still true on the row:
  // it expired, it was never paid, the buyer explicitly opted in to one
  // reminder, and none was sent yet. Rows without expires_at (everything
  // before this feature) and rows without consent can never match.
  const found = await db.prepare(
    "SELECT o.id, o.account_id, o.tier_id, o.period, o.amount_cents, a.email FROM pay_orders o JOIN accounts a ON a.id = o.account_id" +
    " WHERE o.reminder_consent = 1 AND o.reminder_sent_at IS NULL AND o.expires_at IS NOT NULL AND o.expires_at < ?" +
    " AND o.status = 'pending' ORDER BY o.created_at LIMIT 50"
  ).bind(nowIso).all();
  const rows = (found?.results ?? []).filter((row) => row.email);

  let sent = 0;
  let failed = 0;
  for (const row of rows) {
    // Claim first, atomically: reminder_sent_at leaves NULL exactly once per
    // checkout, so a retry, a duplicate trigger or a concurrent run can never
    // send a second reminder.
    const claim = await db.prepare(
      "UPDATE pay_orders SET reminder_sent_at = ? WHERE id = ? AND reminder_sent_at IS NULL AND status = 'pending'"
    ).bind(nowIso, row.id).run();
    if (!claim?.meta?.changes) continue;
    try {
      const message = reminderEmail(row, env);
      if (send) await send({ to: row.email, checkoutId: row.id, ...message });
      else {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ to: row.email, subject: message.subject, text: message.text, checkoutId: row.id }),
        });
        if (!response.ok) throw new Error(`status_${response.status}`);
      }
      sent += 1;
    } catch (error) {
      // The row counts as sent only once the send succeeded: release the claim
      // so a later run can try again — still never more than one delivery.
      await db.prepare("UPDATE pay_orders SET reminder_sent_at = NULL WHERE id = ? AND reminder_sent_at = ?").bind(row.id, nowIso).run();
      failed += 1;
      console.warn(`checkout-reminder-send-failed:${row.id}: ${String(error?.message || error).slice(0, 200)}`);
    }
  }
  return { enabled: true, eligible: rows.length, sent, failed };
}
