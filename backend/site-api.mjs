// AI Clipping's own API. Each route answers JSON; errors are {error: <code>}.
// Sign-in is Google; payment goes through the owner's Waffo store, turned off while sales are paused.

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });
const fail = (code, status) => json({ error: code }, status);

// Paid tiers, as /pricing/ states them (same ids as the pricing contract).
export const TIERS = {
  creator: { minutes: 600, upload_gb: 10, price_cents: 1200, period: "month", intro_price_cents: 399 },
  "creator-annual": { minutes: 600, upload_gb: 10, price_cents: 12000, period: "year" },
  studio: { minutes: 2400, upload_gb: 10, price_cents: 2900, period: "month" },
  "studio-annual": { minutes: 2400, upload_gb: 10, price_cents: 28800, period: "year" },
  "minutes-300": { minutes: 300, upload_gb: 10, price_cents: 1900, one_time: true },
};
const FREE = { id: "free", price_cents: 0, period: "none", minutes_limit: 0, upload_limit_bytes: 1073741824, features: ["unlimited local clipping", "MP4 and WebM export", "no account needed"] };

const clean = (s) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim() : "");
const validEmail = (s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s || "");
const sha256 = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const cookie = (request, name) => request.headers.get("cookie")?.split(";").map((p) => p.trim()).find((p) => p.startsWith(name + "="))?.slice(name.length + 1);

async function salesOn(env) {
  return env.PUBLIC_SALES_ALLOWED === "true" && Boolean(env.PAYMENT_MERCHANT_ID && env.WAFFO_STORE_ID);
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
      const { intro_price_cents, ...rest } = t as Record<string, unknown>;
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
    if (!db || !sid) return json({ signedIn: false }, sid ? 401 : 200);
    if (!sid) return json({ signedIn: false });
    const row = await db.prepare("SELECT a.id, a.email, a.name, a.picture, a.plan, a.subscription, a.period, a.minutes_used, a.minutes_used_window_start FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.id = ? AND s.expires_at > ?").bind(sid, new Date().toISOString()).first();
    if (!row) return fail("unauthorized", 401);
    const limit = row.plan === "free" ? 0 : (TIERS[row.plan]?.minutes ?? 0) * 60;
    return json({ signedIn: true, user: { email: row.email, name: row.name, picture: row.picture }, plan: row.plan, subscription: Boolean(row.subscription), period: row.period, minutesUsed: Math.round(row.minutes_used / 60), minutesLimit: limit / 60 });
  }
  if (route === "POST /api/auth/logout") {
    const sid = cookie(request, "sid");
    if (db && sid) await db.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
    const headers = { "set-cookie": "sid=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0" };
    if (request.headers.get("x-requested-with") === "fetch") return json({ ok: true }, 200, headers);
    return new Response(null, { status: 303, headers: { ...headers, location: "/" } });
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
    return new Response(null, { status: 303, headers: { "set-cookie": [`sid=${sid}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`, "oauth=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"], location: safeReturn(saved[1]) } });
  }

  // ---- cloud clipping (paid minutes) ------------------------------------
  if (route === "POST /api/cloud/transcribe") {
    const auth = await requireAccount(request, env);
    if (auth.error) return fail(auth.error, auth.status);
    if (!(await salesOn(env))) return fail("sales_paused", 403);
    if (!env.DEEPGRAM_API_KEY) return fail("api_key_missing", 503);
    if (!auth.row.plan || auth.row.plan === "free") return fail("no_cloud_minutes", 402);
    const bytes = await readLimited(request, 25 * 1024 * 1024);
    if (!bytes) return fail("too_large", 413);
    const minutes = Math.ceil((Number(url.searchParams.get("minutes")) || bytes.length / 12000 / 60) / 60);
    if (TIERS[auth.row.plan]?.minutes && auth.row.minutes_used + minutes > TIERS[auth.row.plan].minutes * 60) return fail("minute_limit", 402);
    const r = await fetch(`https://api.deepgram.com/v1/listen?model=nova-3&smart_format=true&diarize=true&redaction=true`, { method: "POST", headers: { authorization: `Bearer ${env.DEEPGRAM_API_KEY}`, "content-type": url.searchParams.get("mime") || "audio/wav" }, body: bytes }).catch(() => null);
    if (!r?.ok) return fail("transcription_failed", 502);
    const out = await r.json();
    const used = Math.round((out.metadata?.duration ?? 0));
    if (used > 0) await spendMinutes(db, auth.row, used);
    return json({ transcript: out.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "", words: out.results?.channels?.[0]?.alternatives?.[0]?.words ?? [], duration: used });
  }
  if (route === "POST /api/cloud/titles") {
    const auth = await requireAccount(request, env);
    if (auth.error) return fail(auth.error, auth.status);
    if (!env.LLM_API_KEY) return fail("api_key_missing", 503);
    let body; try { body = await request.json(); } catch { return fail("bad_request", 400); }
    const transcript = clean(body?.transcript).slice(0, 4000);
    if (transcript.length < 20) return fail("invalid_input", 402);
    if (auth.row.plan === "free") return fail("no_cloud_minutes", 402);
    const r = await fetch("https://api.openai.com/v1/chat/completions", { method: "POST", headers: { authorization: `Bearer ${env.LLM_API_KEY}`, "content-type": "application/json" }, body: JSON.stringify({ model: "gpt-4o-mini", messages: [{ role: "system", content: "Write 5 short, specific titles for a video clip. One per line. No numbering." }, { role: "user", content: transcript }], max_tokens: 200 }) }).catch(() => null);
    if (!r?.ok) return fail("titles_failed", 502);
    const out = await r.json();
    const titles = String(out.choices?.[0]?.message?.content || "").split("\n").map((t) => t.replace(/^[\d.)\-\s]+/, "").trim()).filter(Boolean).slice(0, 5);
    return json({ titles });
  }

  // ---- payments --------------------------------------------------------
  if (route === "GET /api/pay/checkout") {
    const plan = url.searchParams.get("plan");
    if (!TIERS[plan]) return fail("unknown_plan", 400);
    const auth = await requireAccount(request, env);
    if (auth.error) return fail(auth.error, auth.status);
    if (!(await salesOn(env))) return fail("sales_paused", 403);
    return fail("store_not_configured", 503);
  }
  if (route === "GET /api/pay/status") {
    const mode = env.PAYMENT_ACCESS_TOKEN?.startsWith("wsk_live") ? "live" : "test";
    return json({ keysBound: Boolean(env.PAYMENT_ACCESS_TOKEN), mode: env.PAYMENT_ACCESS_TOKEN ? mode : "setup", project: env.SHIPSITE_PROJECT_ID || null, products: Object.fromEntries(Object.keys(TIERS).map((id) => [id, null])) });
  }
  if (route === "GET /api/pay/return") {
    const auth = await requireAccount(request, env);
    if (!auth.error) await refreshPlanFromProvider(auth.row, env, db);
    return new Response(null, { status: 303, headers: { location: safeReturn(url.searchParams.get("returnTo")) || "/pricing/?paid=1" } });
  }
  if (route === "GET /api/pay/portal") {
    const auth = await requireAccount(request, env);
    if (auth.error) return fail(auth.error, auth.status);
    if (!auth.row.subscription) return fail("no_subscription", 400);
    if (!(await salesOn(env)) && !env.WAFFO_STORE_ID) return fail("not_configured", 503);
    return fail("store_not_configured", 503);
  }
  if (route === "POST /api/pay/webhook") {
    const raw = await request.text();
    const secret = env.WAFFO_WEBHOOK_KEY || env.PAYMENT_WEBHOOK_SECRET;
    if (!secret) return fail("not_configured", 503);
    const signature = request.headers.get("waffo-signature") || request.headers.get("x-waffo-signature") || "";
    const expected = await hmac(secret, raw);
    if (!signature || !timingSafe(signature, expected)) return fail("bad_signature", 400);
    if (!db) return fail("not_configured", 503);
    let event; try { event = JSON.parse(raw); } catch { return fail("bad_request", 400); }
    const eventId = String(event.id || event.data?.id || "");
    if (!eventId) return fail("bad_request", 400);
    const order = event.data ?? event;
    const orderId = String(order.id || order.order_id || "");
    const kind = event.type || event.event_type || "unknown";
    const account = await db.prepare("SELECT * FROM pay_orders WHERE provider = 'waffo' AND order_id = ?").bind(orderId).first();
    // A valid signature proves the account only: the order must be this project's own saved checkout.
    if (!account || account.project_id !== env.SHIPSITE_PROJECT_ID) return json({ ok: true, ignored: "unknown_order" });
    const applied = await db.prepare("INSERT OR IGNORE INTO pay_events (id, applied_at) VALUES (?, ?)").bind(`${kind}:${eventId}`, new Date().toISOString()).run();
    if (!applied.meta.changes) return json({ ok: true, duplicate: true });
    const isPurchase = /paid|completed|succeeded|purchase|activated|renew/.test(kind);
    const isRefund = /refund/.test(kind);
    if (isPurchase) {
      await grantPlan(db, account, order);
      await db.prepare("UPDATE pay_orders SET status = 'paid' WHERE id = ?").bind(account.id).run();
    } else if (isRefund) {
      await db.prepare("UPDATE accounts SET plan = 'free', subscription = 0 WHERE id = (SELECT account_id FROM pay_orders WHERE id = ?)").bind(account.id).run();
      await db.prepare("UPDATE pay_orders SET status = 'refunded' WHERE id = ?").bind(account.id).run();
    }
    return json({ ok: true });
  }
  if (route === "POST /api/_site/events") {
    let body; try { body = await request.json(); } catch { return fail("bad_request", 400); }
    if (body?.name === "trial_task") return fail("forbidden", 403);
    return json({ ok: true });
  }
  if (route === "GET /api/pay/plan" || path.startsWith("/api/pay/")) return fail("not_found", 404);

  if (path.startsWith("/api/")) return fail("not_found", 404);
  return null;
}

function safeReturn(to) {
  return typeof to === "string" && to.startsWith("/") && !to.startsWith("//") && !/\s/.test(to) ? to : "/";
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
async function requireAccount(request, env) {
  const sid = cookie(request, "sid");
  if (!env.DB || !sid) return { error: "unauthorized", status: 401 };
  const row = await env.DB.prepare("SELECT * FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.id = ? AND s.expires_at > ?").bind(sid, new Date().toISOString()).first();
  if (!row) return { error: "unauthorized",  status: 401 };
  if (row.expires_at < new Date(Date.now() + 3600000).toISOString()) await env.DB.prepare("UPDATE sessions SET expires_at = ? WHERE id = ?").bind(new Date(Date.now() + 30 * 86400000).toISOString(), sid).run();
  return { row };
}
async function spendMinutes(db, row, seconds) {
  await db.prepare("UPDATE accounts SET minutes_used = minutes_used + ?, minutes_used_window_start = COALESCE(minutes_used_window_start, ?) WHERE id = ?").bind(seconds, new Date().toISOString(), row.id).run();
}
function planFromWaffo(order) {
  const tier = order?.metadata?.shipsite_tier_id || order?.metadata?.tier || "";
  const period = order?.metadata?.period || "monthly";
  return TIERS[tier] ? { tier, period: period === "yearly" ? "yearly" : "monthly" } : null;
}
async function grantPlan(db, orderRow, providerOrder) {
  const plan = planFromWaffo(providerOrder) || { tier: orderRow.tier_id, period: orderRow.period };
  if (TIERS[plan.tier]?.one_time) return; // packs add minutes elsewhere; nothing recurring to grant
  await db.prepare("UPDATE accounts SET plan = ?, subscription = 1, period = ?, plan_paid_at = ?, plan_renews_at = ?, minutes_used = 0, minutes_used_window_start = ? WHERE id = (SELECT account_id FROM pay_orders WHERE id = ?) OR id = ?").bind(plan.tier, plan.period, new Date().toISOString(), new Date(Date.now() + 30 * 86400000).toISOString(), new Date().toISOString(), orderRow.id, orderRow.account_id || "").run();
}
async function refreshPlanFromProvider(row, env, db) { void row; void env; void db; }

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", digest: "SHA-256" }, false, ["sign"]);
  return [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function timingSafe(a, b) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = a.length; i--;) { d |= a.charCodeAt(i) ^ b.charCodeAt(i); }
  return d === 0;
}

export { TIERS as tiers };
