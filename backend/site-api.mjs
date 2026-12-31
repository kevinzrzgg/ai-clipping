// AI Clipping's own API. Each route answers JSON; errors are {error: <code>}.
// Sign-in is Google; payment goes through the owner's Waffo store, turned off while sales are paused.
import { payCredentials, withKey, createCheckoutSession, portalUrlFor, verifyWebhook, graphql } from "./waffo.mjs";
import { recordTrialTask } from "./trial-task.mjs";


const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
const fail = (code, status) => json({ error: code }, status);

// Paid tiers, exactly as the pricing contract states them (same ids and numbers
// as /pricing/ shows). creator carries the entry offer: first month $2, once,
// for new customers; renewal at the regular $12/month.
export const TIERS = {
  creator: { label: "Pro", minutes: 600, upload_gb: 5, retention_days: 7, ai_titles: 200, price_cents: 1200, period: "month", intro_price_cents: 200, intro_terms: "First month $2 for new customers, once; renews at the regular price" },
  "creator-annual": { label: "Pro yearly", minutes: 600, upload_gb: 5, retention_days: 7, ai_titles: 200, price_cents: 12000, period: "year" },
  studio: { label: "Studio", minutes: 2400, upload_gb: 10, retention_days: 30, ai_titles: 1000, price_cents: 2900, period: "month" },
  "studio-annual": { label: "Studio yearly", minutes: 2400, upload_gb: 10, retention_days: 30, ai_titles: 1000, price_cents: 28800, period: "year" },
  "minutes-300": { label: "Credit pack", minutes_total: 300, upload_gb: 10, retention_days: 7, ai_titles: 100, price_cents: 1900, one_time: true },
};
const FREE = { id: "free", label: "Free", price_cents: 0, period: "none", minutes_limit: 0, upload_limit_bytes: 2147483648, features: ["unlimited local clipping", "MP4 and WebM export", "no account needed"] };

const clean = (s) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");
const validEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s || "");
const sha256 = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const cookie = (request, name) => request.headers.get("cookie")?.split(";").map((p) => p.trim()).find((p) => p.startsWith(name + "="))?.slice(name.length + 1);

// The Waffo product id each tier charges with (created and tagged shipsite_tier_id
// in the owner's store; recorded in wrangler.toml so deploys keep them).
const PRODUCT_VAR = { creator: "WAFFO_PRODUCT_CREATOR", "creator-annual": "WAFFO_PRODUCT_CREATOR_ANNUAL", studio: "WAFFO_PRODUCT_STUDIO", "studio-annual": "WAFFO_PRODUCT_STUDIO_ANNUAL", "minutes-300": "WAFFO_PRODUCT_PACK_300" };
async function salesOn(env) {
  return env.PUBLIC_SALES_ALLOWED === "true" && Boolean(payCredentials(env) && env.WAFFO_STORE_ID);
}

// Cloud job cost basis: the pricing contract's cost_basis for the cloud lane,
// Deepgram Nova-3 pre-recorded pay-as-you-go list price, $0.0052 per audio minute.
const CLOUD_COST_MICROS_PER_MINUTE = 5200;

/** One server-only trial_task row per logical cloud job, written at final
 *  settlement (backend/trial-task.mjs). The logical job is the account's upload:
 *  the same account uploading the same bytes settles the same jobId, so a retry
 *  neither double-counts nor duplicates (the write is INSERT-or-IGNORE). Only
 *  verified server facts go in: the session proves the account, the provider's
 *  own metadata proves the minutes. It never runs on preview (trial-task.mjs
 *  gates on production) and the browser event route rejects the name outright,
 *  so no page or probe can write it. Measurement must never change the answer. */
async function settleTrialTask(db, env, task) {
  if (!db) return false;
  try {
    const now = new Date().toISOString();
    return await recordTrialTask(db, {
      completedAt: now,
      coveredFrom: now, // measurement is continuous and complete from this row on; nothing earlier is covered
      projectId: env.SHIPSITE_PROJECT_ID,
      analyticsAllowed: true,
      production: env.SHIPSITE_ENVIRONMENT === "production",
      realVisitor: true, // a session-verified account; unauthenticated probes stop at requireAccount
      ...task,
    });
  } catch { return false; } // the record must never break the route's answer
}

export async function handleSiteApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/$/, "");
  const method = request.method;
  const route = `${method} ${path}`;
  const db = env.DB;

  // ---- contact ---------------------------------------------------------
  if (route === "POST /api/_site/contact") {
    if (!db) return fail("not_configured", 503);
    // At most 5 messages per IP per rolling hour (contact_rate, migrations/0002).
    const ip = request.headers.get("cf-connecting-ip") || "0.0.0.0";
    const hourAgo = new Date(Date.now() - 3600000).toISOString();
    const recent = await db.prepare("SELECT COUNT(*) AS n FROM contact_rate WHERE ip = ? AND at > ?").bind(ip, hourAgo).first();
    if ((recent?.n ?? 0) >= 5) return fail("rate_limited", 429);
    // The form posts FormData; the API also accepts JSON, so both reach the owner's inbox table.
    let body;
    try {
      const type = request.headers.get("content-type") || "";
      if (type.includes("application/json")) body = await request.json();
      else {
        const form = await request.formData();
        body = Object.fromEntries([...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
      }
    } catch (e) { return json({ error: "bad_request", detail: String(e?.message || e) }, 400); }
    const email = clean(body?.email).slice(0, 200);
    const message = clean(body?.message).slice(0, 10000);
    if (!validEmail(email) || message.length < 5) return fail("invalid_input", 400);
    const now = new Date().toISOString();
    await db.batch([
      db.prepare("DELETE FROM contact_rate WHERE at < ?").bind(new Date(Date.now() - 86400000).toISOString()),
      db.prepare("INSERT INTO contact_rate (ip, at) VALUES (?, ?)").bind(ip, now)
    ]);
    // shipsite_contact_messages is the shape the owner's Studio inbox reads: id msg_ + 16 lowercase hex.
    const id = "msg_" + [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await db.prepare("INSERT INTO shipsite_contact_messages (id, path, payload, created_at) VALUES (?, ?, ?, ?)")
      .bind(id, clean(body?.page).slice(0, 200) || "/", JSON.stringify({ name: clean(body?.name).slice(0, 120), email, message }), now).run();
    return json({ ok: true, id });
  }

  // ---- plans -----------------------------------------------------------
  if (route === "GET /api/pay/plan") {
    const selling = await salesOn(env);
    const plans = selling ? Object.entries(TIERS).map(([id, t]) => {
      const { intro_price_cents, ...rest } = t;
      return { id, ...rest, ...(intro_price_cents ? { intro_price_cents } : {}) };
    }) : [];
    return json({ plan: "free", subscription: false, selling, plans, freeTier: FREE });
  }

  // ---- sign-in ---------------------------------------------------------
  if (route === "GET /api/auth/config") {
    const ready = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
    return json({ sign_in_ready: ready, ...(ready ? { one_tap_client_id: env.GOOGLE_CLIENT_ID } : {}) });
  }
  if (route === "GET /api/auth/me") {
    const sid = cookie(request, "sid");
    if (!db) return json({ signedIn: false }, sid ? 401 : 200);
    // The site's own sessions (sid cookie) and the platform broker's sessions
    // (shipsite_session cookie -> shipsite_sessions) both resolve here, so an
    // existing shipsite_sessions row stays valid and its identity's name and
    // picture come from shipsite_bridge_identities.
    let row = sid ? await db.prepare("SELECT a.id, a.email, a.name, a.picture, a.plan, a.subscription, a.period, a.minutes_used, a.minutes_used_window_start, a.pack_minutes, a.pack_minutes_used FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.id = ? AND s.expires_at > ?").bind(sid, new Date().toISOString()).first() : null;
    if (!row) {
      const brokerToken = cookie(request, "shipsite_session");
      if (brokerToken) {
        row = await brokerAccountRow(db, request);
        if (row) {
          const ident = await db.prepare("SELECT name, picture FROM shipsite_bridge_identities WHERE email = (SELECT user_email FROM shipsite_sessions WHERE token_hash = ?) LIMIT 1").bind(await sha256(brokerToken)).first();
          if (ident) row = { ...row, name: row.name || ident.name, picture: row.picture || ident.picture };
        }
      }
    }
    if (!row) return json({ signedIn: false }, 401);
    const limit = row.plan === "free" ? 0 : (TIERS[row.plan]?.minutes ?? 0) * 60;
    return json({ signedIn: true, user: { email: row.email, name: row.name, picture: row.picture }, plan: row.plan, subscription: Boolean(row.subscription), period: row.period, minutesUsed: Math.round(row.minutes_used / 60), minutesLimit: limit / 60, packMinutes: Math.max((row.pack_minutes || 0) - (row.pack_minutes_used || 0), 0) });
  }
  if (route === "POST /api/auth/logout") {
    const sid = cookie(request, "sid");
    const brokerToken = cookie(request, "shipsite_session");
    if (db && sid) await db.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
    // A broker session is revoked by deleting its shipsite_sessions row, so the
    // cookie token can never sign in again even if replayed.
    if (db && brokerToken) await db.prepare("DELETE FROM shipsite_sessions WHERE token_hash = ?").bind(await sha256(brokerToken)).run();
    const headers = new Headers();
    headers.append("Set-Cookie", "sid=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
    headers.append("Set-Cookie", "shipsite_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
    headers.append("Set-Cookie", "shipsite_session_hint=; Path=/; Secure; SameSite=Lax; Max-Age=0");
    if (request.headers.get("x-requested-with") === "fetch") return json({ ok: true }, 200, headers);
    headers.set("Location", "/");
    return new Response(null, { status: 303, headers });
  }
  if (route === "GET /api/auth/google/start") {
    const base = url.origin;
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return fail("not_configured", 503);
    if (!db) return fail("not_configured", 503);
    const state = crypto.randomUUID() + "." + crypto.randomUUID();
    const returnTo = safeReturn(url.searchParams.get("returnTo"));
    await db.prepare("INSERT INTO oauth_states (state, return_to, created_at) VALUES (?, ?, ?)").bind(state, returnTo, new Date().toISOString()).run();
    await db.prepare("DELETE FROM oauth_states WHERE created_at < ?").bind(new Date(Date.now() - 600000).toISOString()).run();
    // The browser proof is per state: attempt A's cookie is never overwritten by attempt B.
    const proof = `oa_${state.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12)}`;
    const res = new Response(null, { status: 303, headers: { "set-cookie": `${proof}=${state}|${returnTo}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`, location: `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, redirect_uri: `${base}/api/auth/google/callback`, response_type: "code", scope: "openid email profile", state, prompt: "select_account" })}` } });
    return res;
  }
  if (route === "GET /api/auth/google/callback") {
    const urlState = url.searchParams.get("state") || "";
    const proof = `oa_${urlState.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12)}`;
    const saved = (cookie(request, proof) || "").split("|");
    const clearOauth = { "set-cookie": `${proof}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` };
    if (url.searchParams.get("error")) return json({ error: "google_denied" }, 400, clearOauth);
    if (!urlState || !saved[0] || saved[0] !== urlState) return fail("bad_state", 400);
    if (!db) return fail("not_configured", 503);
    const consumed = await db.prepare("DELETE FROM oauth_states WHERE state = ? AND created_at >= ? RETURNING return_to")
      .bind(saved[0], new Date(Date.now() - 600000).toISOString()).first();
    if (!consumed) return json({ error: "bad_state" }, 400, clearOauth);
    const tokens = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code: url.searchParams.get("code") || "", client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: `${url.origin}/api/auth/google/callback`, grant_type: "authorization_code" }) }).then((r) => r.json()).catch(() => null);
    if (!tokens?.id_token) return fail("token_exchange_failed", 502);
    const me = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { authorization: `Bearer ${tokens.access_token}` } }).then((r) => r.json()).catch(() => null);
    if (!me?.email) return fail("no_email", 400);
    if (!db) return fail("not_configured", 503);
    const now = new Date().toISOString();
    await db.prepare("INSERT INTO accounts (id, created_at, email, name, picture) VALUES (?, ?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET name = excluded.name, picture = excluded.picture")
      .bind(crypto.randomUUID(), now, me.email.toLowerCase(), me.name || null, me.picture || null).run();
    const account = await db.prepare("SELECT id FROM accounts WHERE email = ?").bind(me.email.toLowerCase()).first();
    const sid = crypto.randomUUID() + crypto.randomUUID();
    await db.prepare("INSERT INTO sessions (id, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(sid, account.id, now, new Date(Date.now() + 30 * 86400000).toISOString()).run();
    // Fetch Headers stringifies an array into one comma-joined set-cookie, so the
    // browser stores none of the later cookies. Append each cookie on its own.
    const headers = new Headers();
    headers.append("Set-Cookie", `sid=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`);
    headers.append("Set-Cookie", "shipsite_session_hint=1; Path=/; Secure; SameSite=Lax; Max-Age=2592000");
    headers.append("Set-Cookie", `${proof}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
    headers.set("Location", safeReturn(saved[1]));
    return new Response(null, { status: 303, headers });
  }

  // ---- cloud clipping (paid minutes) ------------------------------------
  if (route === "POST /api/cloud/transcribe") {
    const auth = await requireAccount(request, env);
    if (auth.error) return fail(auth.error, auth.status);
    if (!(await salesOn(env))) return fail("sales_paused", 403);
    if (!env.DEEPGRAM_API_KEY) return fail("api_key_missing", 503);
    const bytes = await readLimited(request, 25 * 1024 * 1024);
    if (!bytes) return fail("too_large", 413);
    const minutes = Math.ceil((Number(url.searchParams.get("minutes")) || bytes.length / 12000 / 60) / 60);
    // A paid plan draws its monthly window; pack minutes stand alone for 'free' accounts.
    const packLeft = Math.max((auth.row.pack_minutes || 0) - (auth.row.pack_minutes_used || 0), 0);
    const tierMinutes = TIERS[auth.row.plan]?.minutes || 0;
    // The logical job is this account's upload: the same bytes from the same
    // account settle one jobId no matter how many times the client retries.
    const jobKey = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const settle = (outcome, access, extra = {}) =>
      settleTrialTask(db, env, { jobId: auth.row.id + ":" + jobKey, outcome, access, hit: false, accountRef: auth.row.id, ...extra });
    if (tierMinutes <= 0 && packLeft <= 0) {
      // The free lane's own allowance is 0 cloud minutes per 30 days (FREE has no
      // cloud minutes): the attempt reaches it, so this row carries hit=1, which
      // trial-task.mjs keeps at 1 only the first time for the account.
      await settle("error", "free", { allowance: 0, hit: true, supersedeError: true });
      return fail("no_cloud_minutes", 402);
    }
    if (tierMinutes > 0 && auth.row.minutes_used + minutes > tierMinutes * 60) {
      await settle("error", "paid", { supersedeError: true }); // allowance is the free limit; not this account's policy
      return fail("minute_limit", 402);
    }
    if (tierMinutes <= 0 && minutes > packLeft) {
      await settle("error", "paid", { supersedeError: true });
      return fail("minute_limit", 402);
    }
    const r = await fetch(`https://api.deepgram.com/v1/listen?model=nova-3&smart_format=true&diarize=true&redaction=true`, { method: "POST", headers: { authorization: `Bearer ${env.DEEPGRAM_API_KEY}`, "content-type": url.searchParams.get("mime") || "audio/wav" }, body: bytes }).catch(() => null);
    if (!r?.ok) {
      // The provider answered no duration, so what it billed for the attempt is
      // unknown and the total including attempts stays unknown (null), never a
      // price estimate.
      await settle("error", "paid", { supersedeError: true });
      return fail("transcription_failed", 502);
    }
    const out = await r.json();
    const used = Math.round((out.metadata?.duration ?? 0));
    if (used > 0) await spendMinutes(db, auth.row, used);
    // The provider's own metadata.duration is the only proven cost basis for the
    // total; without it cost_micros stays null rather than an estimate.
    const proven = typeof out.metadata?.duration === "number" && Number.isFinite(out.metadata.duration);
    await settle("ok", "paid", { supersedeError: true, costMicros: proven ? Math.round((out.metadata.duration / 60) * CLOUD_COST_MICROS_PER_MINUTE) : null });
    return json({ transcript: out.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "", words: out.results?.channels?.[0]?.alternatives?.[0]?.words ?? [], duration: used });
  }
  if (route === "POST /api/cloud/titles") {
    const auth = await requireAccount(request, env);
    if (auth.error) return fail(auth.error, auth.status);
    if (!env.LLM_API_KEY) return fail("api_key_missing", 503);
    let body; try { body = await request.json(); } catch { return fail("bad_request", 400); }
    const transcript = clean(body?.transcript).slice(0, 4000);
    if (transcript.length < 20) return fail("invalid_input", 402);
    if (auth.row.plan === "free" && Math.max((auth.row.pack_minutes || 0) - (auth.row.pack_minutes_used || 0), 0) <= 0) return fail("no_cloud_minutes", 402);
    const r = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { authorization: `Bearer ${env.LLM_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ model: "gpt-4o-mini", messages: [{ role: "system", content: "Write 5 short, specific titles for a video clip. One per line. No numbering." }, { role: "user", content: transcript }], max_tokens: 200 }) }).catch(() => null);
    if (!r?.ok) return fail("titles_failed", 502);
    const out = await r.json();
    const titles = String(out.choices?.[0]?.message?.content || "").split("\n").map((t) => t.replace(/^[\d.)\-\s]+/, "").trim()).filter(Boolean).slice(0, 5);
    return json({ titles });
  }

  // ---- payments --------------------------------------------------------
  if (route === "GET /api/pay/checkout") {
    const plan = url.searchParams.get("plan");
    const tier = TIERS[plan];
    if (!tier) {
      await recordCheckoutEvent(db, "checkout_error", request, { plan: String(plan || ""), error: "unknown_plan" });
      return checkoutFail(request, String(plan || ""), "unknown_plan", 400);
    }
    const auth = await requireAccount(request, env);
    if (auth.error) {
      // A visitor who clicks a buy link before signing in goes through sign-in first
      // (returnTo leads straight back to this checkout), never a raw JSON error page.
      // The sign-in-required moment is recorded so the funnel shows this drop.
      if (auth.status === 401) {
        await recordCheckoutEvent(db, "sign_in_required", request, { plan });
        return new Response(null, { status: 303, headers: { location: `/api/auth/google/start?returnTo=${encodeURIComponent(url.pathname + url.search)}` } });
      }
      await recordCheckoutEvent(db, "checkout_error", request, { plan, error: auth.error });
      return checkoutFail(request, plan, auth.error, auth.status);
    }
    if (!db) return fail("not_configured", 503);
    if (!(await salesOn(env))) {
      await recordCheckoutEvent(db, "checkout_error", request, { plan, error: "sales_paused" });
      return checkoutFail(request, plan, "sales_paused", 403);
    }
    const productId = env[PRODUCT_VAR[plan]];
    if (!productId) {
      await recordCheckoutEvent(db, "checkout_error", request, { plan, error: "product_missing" });
      return checkoutFail(request, plan, "product_missing", 503);
    }
    const returnTo = safeReturn(url.searchParams.get("returnTo")) || "/pricing/?paid=1";
    // The intro ($2 first month) is for first purchases only: never again after
    // any paid order, and never for an account already on a plan.
    let withTrial = false;
    if (tier.intro_price_cents) {
      const before = await db.prepare("SELECT COUNT(*) AS n FROM pay_orders WHERE account_id = ? AND status IN ('paid','refunded')").bind(auth.row.id).first();
      withTrial = (before?.n ?? 0) === 0 && (!auth.row.plan || auth.row.plan === "free");
    }
    const period = tier.one_time ? "once" : tier.period === "year" ? "yearly" : "monthly";
    const mode = payCredentials(env).mode;
    const externalId = "ord_" + [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, "0")).join("");
    // The opaque order is saved before the buyer is sent away, so a return or a
    // webhook can only ever grant this exact, project-bound checkout.
    await db.prepare("INSERT INTO pay_orders (id, created_at, project_id, mode, store_id, provider, checkout_id, order_id, account_id, session_id, tier_id, period, amount_cents, currency, status) VALUES (?, ?, ?, ?, ?, 'waffo', '', '', ?, ?, ?, ?, ?, 'USD', 'pending')")
      .bind(externalId, new Date().toISOString(), String(env.SHIPSITE_PROJECT_ID || ""), mode, env.WAFFO_STORE_ID || "", auth.row.id, cookie(request, "sid") || "", plan, period, withTrial ? tier.intro_price_cents : tier.price_cents).run();
    let session;
    try {
      session = await withKey(env, (creds) => createCheckoutSession(creds, {
        productId,
        currency: "USD",
        buyerEmail: auth.row.email,
        lockBuyerEmail: true,
        successUrl: `${url.origin}/api/pay/return?order=${externalId}&returnTo=${encodeURIComponent(returnTo)}`,
        expiresInSeconds: 1800,
        metadata: { shipsite_project_id: String(env.SHIPSITE_PROJECT_ID || ""), shipsite_tier_id: plan, period },
        orderMerchantExternalId: externalId,
        ...(withTrial ? { withTrial: true } : {}),
      }));
    } catch (e) {
      const detail = String(e?.errors?.[0]?.message || e?.message || e).slice(0, 200);
      await db.prepare("UPDATE pay_orders SET status = 'failed' WHERE id = ?").bind(externalId).run();
      await recordCheckoutEvent(db, "checkout_error", request, { plan, error: "checkout_failed", detail });
      return checkoutFail(request, plan, "checkout_failed", 502, detail);
    }
    await db.prepare("UPDATE pay_orders SET checkout_id = ? WHERE id = ?").bind(String(session?.sessionId || ""), externalId).run();
    if (!session?.checkoutUrl) {
      const detail = "provider returned no checkout url";
      await recordCheckoutEvent(db, "checkout_error", request, { plan, error: "checkout_failed", detail });
      return checkoutFail(request, plan, "checkout_failed", 502, detail);
    }
    // The payment page is about to open. The visitor's buy press is this request:
    // the page leaves for the provider before a click beacon can be stored, so the
    // row is written here, before the redirect, with the client event id shape.
    await recordCheckoutEvent(db, "cta_click", request, { label: "buy", plan_id: plan, offer_id: plan, order_id: externalId, provider: "waffo" });
    await recordCheckoutEvent(db, "checkout_started", request, { plan_id: plan, offer_id: plan, order_id: externalId, provider: "waffo" });
    return new Response(null, { status: 303, headers: { location: String(session.checkoutUrl) } });
  }
  if (route === "GET /api/pay/status") {
    const creds = payCredentials(env);
    return json({
      keysBound: Boolean(creds && env.WAFFO_STORE_ID),
      mode: creds ? creds.mode : "setup",
      selling: await salesOn(env),
      project: env.SHIPSITE_PROJECT_ID || null,
      products: Object.fromEntries(Object.keys(TIERS).map((id) => [id, env[PRODUCT_VAR[id]] || null])),
    });
  }
  if (route === "GET /api/pay/return") {
    const auth = await requireAccount(request, env);
    if (!auth.error) await refreshPlanFromProvider(auth.row, env, db);
    return new Response(null, { status: 303, headers: { location: safeReturn(url.searchParams.get("returnTo")) || "/pricing/?paid=1" } });
  }
  if (route === "GET /api/pay/portal") {
    // Answer by how the caller asked: a browser that opens the link is sent to
    // sign-in (or to pricing) with a redirect; the page's own fetch keeps JSON.
    const nav = isBrowserNav(request);
    const auth = await requireAccount(request, env);
    if (auth.error) {
      if (auth.status === 401 && nav) return new Response(null, { status: 303, headers: { location: `/api/auth/google/start?returnTo=${encodeURIComponent("/api/pay/portal")}` } });
      return fail(auth.error, auth.status);
    }
    if (!auth.row.subscription) {
      if (nav) return new Response(null, { status: 303, headers: { location: "/pricing/" } });
      return fail("no_subscription", 400);
    }
    if (!(await salesOn(env))) return fail("sales_paused", 403);
    try {
      const link = await withKey(env, (creds) => portalUrlFor(creds, env.WAFFO_STORE_ID, auth.row.email));
      if (!link) return fail("portal_failed", 502);
      return new Response(null, { status: 303, headers: { location: String(link) } });
    } catch (e) { return json({ error: "portal_failed", detail: String(e?.message || e).slice(0, 200) }, 502); }
  }
  if (route === "POST /api/pay/webhook") {
    // A Stripe event reaches fulfillment only after its signature is checked:
    // here with STRIPE_WEBHOOK_SECRET, or on POST /api/pay/relay by the relay
    // module. Both land in the same fulfillStripeEvent, so a retry on either
    // grants once. Waffo's own webhook below is unchanged.
    if (env.STRIPE_WEBHOOK_SECRET && request.headers.get("stripe-signature")) {
      const rawStripe = await request.text();
      const verifiedStripe = await verifyStripeSignature(rawStripe, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET).catch(() => false);
      if (!verifiedStripe) return fail("bad_signature", 400);
      let stripeEvent; try { stripeEvent = JSON.parse(rawStripe); } catch { return fail("bad_request", 400); }
      const fulfilled = await fulfillStripeEvent(stripeEvent, env).catch(() => false);
      if (!fulfilled) return fail("not_configured", 503);
      return json(fulfilled);
    }
    const raw = await request.text();
    const mode = env.PAYMENT_MODE === "live" ? "live" : "test";
    const signature = request.headers.get("x-waffo-signature") || request.headers.get("waffo-signature") || "";
    const verified = await verifyWebhook(mode, raw, signature).catch(() => false);
    if (!verified) return fail("bad_signature", 400);
    if (!db) return fail("not_configured", 503);
    let event; try { event = JSON.parse(raw); } catch { return fail("bad_request", 400); }
    const kind = String(event.eventType || event.type || "unknown");
    const eventId = String(event.eventId || event.id || "");
    const data = event.data ?? event;
    const orderId = String(data?.orderId || "");
    if (event.storeId && env.WAFFO_STORE_ID && event.storeId !== env.WAFFO_STORE_ID) return json({ ok: true, ignored: "other_store" });
    // The signature proves the account only: grant only this project's own saved checkout.
    const ext = String(data?.orderMerchantExternalId || "");
    let orderRow = ext ? await db.prepare("SELECT * FROM pay_orders WHERE id = ? AND provider = 'waffo'").bind(ext).first() : null;
    if (!orderRow && data?.sessionId) orderRow = await db.prepare("SELECT * FROM pay_orders WHERE checkout_id = ? AND provider = 'waffo'").bind(String(data.sessionId)).first();
    if (!orderRow && orderId) orderRow = await db.prepare("SELECT * FROM pay_orders WHERE order_id = ? AND provider = 'waffo'").bind(orderId).first();
    if (!orderRow || String(orderRow.project_id) !== String(env.SHIPSITE_PROJECT_ID || "")) return json({ ok: true, ignored: "unknown_order" });
    const applied = await db.prepare("INSERT OR IGNORE INTO pay_events (id, applied_at) VALUES (?, ?)")
      .bind(`${kind}:${eventId || orderId || String(data?.sessionId || "")}`, new Date().toISOString()).run();
    if (!applied.meta.changes) return json({ ok: true, duplicate: true });
    // Keep the provider's order id on our row as soon as it is known.
    if (orderId && orderRow.order_id !== orderId) await db.prepare("UPDATE pay_orders SET order_id = ? WHERE id = ?").bind(orderId, orderRow.id).run();
    if (kind.startsWith("checkout.")) return json({ ok: true }); // acknowledged only; the settled order event grants
    const meta = data?.metadata || data?.orderMetadata || {};
    if (meta.shipsite_project_id && String(meta.shipsite_project_id) !== String(env.SHIPSITE_PROJECT_ID || "")) return json({ ok: true, ignored: "project_mismatch" });
    const isPurchase = /order\.completed|subscription\.activated|payment_succeeded|renewed|recovered/.test(kind);
    if (isPurchase) {
      await grantPlan(db, orderRow, data);
      await db.prepare("UPDATE pay_orders SET status = 'paid' WHERE id = ?").bind(orderRow.id).run();
    } else if (kind === "subscription.canceled") {
      await db.prepare("UPDATE accounts SET plan = 'free', subscription = 0 WHERE id = ?").bind(orderRow.account_id).run();
      await db.prepare("UPDATE pay_orders SET status = 'canceled' WHERE id = ?").bind(orderRow.id).run();
    } else if (/refund/.test(kind) && /succeeded/.test(kind)) {
      const tier = TIERS[orderRow.tier_id];
      if (tier?.one_time) await db.prepare("UPDATE accounts SET pack_minutes = MAX(pack_minutes - ?, 0) WHERE id = ?").bind(tier.minutes_total || 0, orderRow.account_id).run();
      else await db.prepare("UPDATE accounts SET plan = 'free', subscription = 0 WHERE id = ?").bind(orderRow.account_id).run();
      await db.prepare("UPDATE pay_orders SET status = 'refunded' WHERE id = ?").bind(orderRow.id).run();
    }
    return json({ ok: true });
  }
  if (route === "POST /api/_site/events") {
    let body; try { body = await request.json(); } catch { return fail("bad_request", 400); }
    const rows = Array.isArray(body?.events) ? body.events : [body];
    if (rows.some((row) => row?.name === "trial_task")) return fail("forbidden", 403);
    if (db) {
      for (const row of rows.slice(0, 20)) {
        const name = String(row?.name ?? "").slice(0, 80);
        if (!name || !/^[a-z][a-z0-9_]{0,63}$/.test(name)) continue;
        try {
          await db.prepare("INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES (?,?,?,?,?,?)")
            .bind(eventId("evt"), name, String(row?.path ?? "/").slice(0, 300), JSON.stringify(row?.props ?? {}), new Date().toISOString(), String(row?.sid ?? "").slice(0, 80))
            .run();
        } catch { /* a failed report must never break the page that sent it */ }
      }
    }
    return json({ ok: true });
  }
  if (route === "GET /api/pay/plan" || path.startsWith("/api/pay/")) return fail("not_found", 404);

  if (path.startsWith("/api/")) return fail("not_found", 404);
  return null;
}

/** The checkout funnel is recorded server-side too: a buy click that never reaches
 *  the provider (sign-in needed, an error) is a real event, so the drop between the
 *  buy click and payment is visible. Recording must never break checkout itself.
 *  The visitor's own press (cta_click) uses the client id shape; server-only rows stay evs_. */
async function recordCheckoutEvent(db, name, request, props) {
  if (!db) return;
  try {
    const url = new URL(request.url);
    await db.prepare("INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES (?,?,?,?,?,?)")
      .bind(eventId(name === "cta_click" ? "evt" : "evs"), name, url.pathname + url.search, JSON.stringify(props), new Date().toISOString(), cookie(request, "sid") || "")
      .run();
  } catch { /* the checkout answer matters more than the record */ }
}

/** A checkout error reached from a buy link click (a browser navigation) never lands
 *  on a raw JSON page: it goes back to the pricing page, whose retry hint already
 *  reads ?checkout=failed&plan=<plan>. fetch calls keep the structured JSON answer. */
/** Client reports are "evt_" + 16 hex. Server-only rows stay "evs_" so this route never writes them. */
function eventId(prefix) {
  return prefix + "_" + [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function checkoutFail(request, plan, code, status, detail) {
  if (isBrowserNav(request)) {
    const tag = /^[a-z0-9][a-z0-9_-]{0,39}$/.test(plan) ? `&plan=${encodeURIComponent(plan)}` : "";
    return new Response(null, { status: 303, headers: { location: `/pricing/?checkout=failed${tag}` } });
  }
  return json(detail ? { error: code, detail } : { error: code }, status);
}

function safeReturn(to) {
  return typeof to === "string" && to.startsWith("/") && !to.startsWith("//") && !/\s/.test(to) ? to : "/";
}
function isBrowserNav(request) {
  return request.headers.get("sec-fetch-mode") === "navigate" || (request.headers.get("accept") || "").includes("text/html");
}
function readLimited(request, max) {
  return new Promise((resolve) => {
    const reader = request.body?.getReader();
    if (!reader) return resolve(null);
    const parts = []; let total = 0;
    (async () => {
      try {
        for (;;) { const { done, value } = await reader.read(); if (done) break; total += value.length; if (total > max) { await reader.cancel(); return resolve(null); } parts.push(value); }
        const out = new Uint8Array(total); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
        resolve(out);
      } catch { resolve(null); }
    })();
  });
}
// The platform's Google broker (lib/shipsite-auth.mjs) signs buyers in with a
// shipsite_session cookie whose row lives in shipsite_sessions (migrations/0005),
// keyed by the SHA-256 hex of the token. brokerAccountRow maps any such session
// onto the same accounts row keyed by email, so checkout and the plan lookups
// read the session the way /api/auth/me does, whichever way the buyer signed in.
async function brokerAccountRow(db, request) {
  const token = cookie(request, "shipsite_session");
  if (!token) return null;
  const sess = await db.prepare("SELECT * FROM shipsite_sessions WHERE token_hash = ? AND expires_at > ?").bind(await sha256(token), new Date().toISOString()).first();
  if (!sess?.user_email) return null;
  let acc = await db.prepare("SELECT * FROM accounts WHERE email = ?").bind(sess.user_email).first();
  if (!acc) {
    await db.prepare("INSERT OR IGNORE INTO accounts (id, created_at, email, plan) VALUES (?, ?, ?, 'free')").bind("acc_" + [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join(""), new Date().toISOString(), sess.user_email).run();
    acc = await db.prepare("SELECT * FROM accounts WHERE email = ?").bind(sess.user_email).first();
  }
  return acc || null;
}
async function requireAccount(request, env) {
  const sid = cookie(request, "sid");
  if (!env.DB) return { error: "unauthorized", status: 401 };
  if (sid) {
    const row = await env.DB.prepare("SELECT * FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.id = ? AND s.expires_at > ?").bind(sid, new Date().toISOString()).first();
    if (row) {
      if (row.expires_at < new Date(Date.now() + 3600000).toISOString()) await env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE id = ?").bind(new Date(Date.now() + 30 * 86400000).toISOString(), sid).run();
      return { row };
    }
  }
  const acc = await brokerAccountRow(env.DB, request);
  if (acc) return { row: acc };
  return { error: "unauthorized", status: 401 };
}
async function spendMinutes(db, row, seconds) {
  // Pack minutes are drawn first; the subscription window only sees the rest.
  const packLeft = Math.max((row.pack_minutes || 0) - (row.pack_minutes_used || 0), 0);
  if (packLeft > 0) {
    const fromPack = Math.min(packLeft, seconds);
    await db.prepare("UPDATE accounts SET pack_minutes_used = pack_minutes_used + ? WHERE id = ?").bind(fromPack, row.id).run();
    seconds -= fromPack;
  }
  if (seconds > 0) await db.prepare("UPDATE accounts SET minutes_used = minutes_used + ?, minutes_used_window_start = COALESCE(minutes_used_window_start, ?) WHERE id = ?").bind(seconds, new Date().toISOString(), row.id).run();
}
function planFromWaffo(order) {
  const meta = order?.metadata || order?.orderMetadata || {};
  const tier = meta.shipsite_tier_id || meta.tier || "";
  const period = meta.period || "monthly";
  return TIERS[tier] ? { tier, period: period === "yearly" ? "yearly" : "monthly" } : null;
}
async function grantPlan(db, orderRow, providerOrder) {
  const plan = planFromWaffo(providerOrder) || { tier: orderRow.tier_id, period: orderRow.period === "yearly" ? "yearly" : "monthly" };
  const now = new Date().toISOString();
  if (TIERS[plan.tier]?.one_time) {
    await db.prepare("UPDATE accounts SET pack_minutes = pack_minutes + ? WHERE id = ?").bind(TIERS[plan.tier].minutes_total || 0, orderRow.account_id).run();
    return;
  }
  const days = plan.period === "yearly" ? 365 : 30;
  await db.prepare("UPDATE accounts SET plan = ?, subscription = 1, period = ?, plan_paid_at = ?, plan_renews_at = ?, minutes_used = 0, minutes_used_window_start = ? WHERE id = ?").bind(plan.tier, plan.period, now, new Date(Date.now() + days * 86400000).toISOString(), now, orderRow.account_id).run();
}
// Bounded authenticated refresh after the buyer returns: only this account's own
// recent pending checkouts, each retrieved from Waffo by its own merchant
// external id. Anything it cannot verify stays pending for the webhook.
async function refreshPlanFromProvider(row, env, db) {
  if (!payCredentials(env) || !env.WAFFO_STORE_ID) return;
  const pending = await db.prepare("SELECT * FROM pay_orders WHERE account_id = ? AND provider = 'waffo' AND status = 'pending' AND COALESCE(checkout_id, '') != '' ORDER BY created_at DESC LIMIT 3").bind(row.id).all();
  for (const ord of pending?.results || []) {
    try {
      const one = ord.period === "once"
        ? await withKey(env, (creds) => graphql(creds,
          `query($s:String!,$f:OnetimeOrderFilter!){ onetimeOrders(storeId:$s, filter:$f, limit:5){ id orderMerchantExternalId status metadata } }`,
          { s: env.WAFFO_STORE_ID, f: { orderMerchantExternalId: { eq: ord.id } } }))
        : await withKey(env, (creds) => graphql(creds,
          `query($s:String!,$f:SubscriptionOrderFilter!){ subscriptionOrders(storeId:$s, filter:$f, limit:5){ id orderMerchantExternalId status metadata } }`,
          { s: env.WAFFO_STORE_ID, f: { orderMerchantExternalId: { eq: ord.id } } }));
      const list = one?.onetimeOrders || one?.subscriptionOrders || [];
      const mine = list.find((o) => String(o.orderMerchantExternalId) === ord.id);
      if (mine && /paid|completed|active|succeeded/i.test(String(mine.status || ""))) {
        await grantPlan(db, ord, { metadata: mine.metadata });
        await db.prepare("UPDATE pay_orders SET status = 'paid', order_id = ? WHERE id = ?").bind(String(mine.id || ""), ord.id).run();
      }
    } catch { /* still pending; the webhook grants when Waffo delivers */ }
  }
}



// ---- Stripe fulfillment, shared by /api/pay/relay and /api/pay/webhook -----
// `event` arrives already verified: the relay module checked OWNER_RELAY_SECRET
// before calling in, and the webhook's Stripe branch checked STRIPE_WEBHOOK_SECRET.
// Nothing here re-checks a signature. Dedupe is by Stripe event id (pay_events)
// and by business effect (a paid order grants once); only this project's own
// saved pay_orders rows are granted, and everything else is acknowledged
// without side effects.
async function verifyStripeSignature(raw, header, secret) {
  const parts = Object.fromEntries(String(header || "").split(",").map((p) => p.trim().split("=")).filter((kv) => kv.length === 2));
  if (!parts.t || !parts.v1) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${parts.t}.${raw}`));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (expected.length !== parts.v1.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ parts.v1.charCodeAt(i);
  if (diff !== 0) return false;
  return Math.abs(Date.now() / 1000 - Number(parts.t)) < 600;
}
export async function fulfillStripeEvent(event, env) {
  const db = env.DB;
  if (!event || !db) return false;
  const type = String(event.type || "");
  const obj = event.data?.object || {};
  if (!/^(checkout\.session\.completed|checkout\.session\.async_payment_succeeded|invoice\.paid|customer\.subscription\.deleted|charge\.refunded)$/.test(type)) return { received: true };
  const applied = await db.prepare("INSERT OR IGNORE INTO pay_events (id, applied_at) VALUES (?, ?)").bind(`stripe:${event.id || `${type}:${obj.id || ""}`}`, new Date().toISOString()).run();
  if (!applied.meta.changes) return { received: true, duplicate: true };
  const meta = obj.metadata || {};
  if (meta.shipsite_project_id && String(meta.shipsite_project_id) !== String(env.SHIPSITE_PROJECT_ID || "")) return { received: true, ignored: "project_mismatch" };
  const ext = String(meta.order_id || meta.orderId || meta.shipsite_order_id || obj.client_reference_id || "");
  let orderRow = ext ? await db.prepare("SELECT * FROM pay_orders WHERE id = ?").bind(ext).first() : null;
  if (!orderRow) {
    for (const id of [...new Set([obj.id, obj.subscription, obj.payment_intent].filter(Boolean).map(String))]) {
      orderRow = await db.prepare("SELECT * FROM pay_orders WHERE checkout_id = ? OR order_id = ? LIMIT 1").bind(id, id).first();
      if (orderRow) break;
    }
  }
  if (!orderRow || String(orderRow.project_id || "") !== String(env.SHIPSITE_PROJECT_ID || "")) return { received: true, ignored: "unknown_order" };
  if (type === "charge.refunded" || type === "customer.subscription.deleted") {
    const tierDef = TIERS[orderRow.tier_id];
    if (tierDef?.one_time) await db.prepare("UPDATE accounts SET pack_minutes = MAX(pack_minutes - ?, 0) WHERE id = ?").bind(tierDef.minutes_total || 0, orderRow.account_id).run();
    else await db.prepare("UPDATE accounts SET plan = 'free', subscription = 0 WHERE id = ?").bind(orderRow.account_id).run();
    await db.prepare("UPDATE pay_orders SET status = ? WHERE id = ?").bind(type === "charge.refunded" ? "refunded" : "canceled", orderRow.id).run();
    return { received: true };
  }
  // An unpaid session stays pending: only a paid settlement grants.
  const paid = type === "invoice.paid" ? obj.paid === true : obj.payment_status === "paid";
  if (!paid) return { received: true, pending: true };
  const tier = String(meta.shipsite_tier_id || orderRow.tier_id || "");
  if (!TIERS[tier]) return { received: true, ignored: "unknown_tier" };
  if (orderRow.status === "paid") return { received: true, duplicate: true };
  if (orderRow.mode && orderRow.mode !== (event.livemode ? "live" : "test")) return { received: true, ignored: "mode_mismatch" };
  await grantPlan(db, orderRow, { metadata: { shipsite_tier_id: tier, period: String(meta.period || orderRow.period) } });
  await db.prepare("UPDATE pay_orders SET status = 'paid', order_id = COALESCE(NULLIF(?, ''), order_id) WHERE id = ?").bind(String(obj.id || ""), orderRow.id).run();
  return { received: true };
}
export { TIERS as tiers };
