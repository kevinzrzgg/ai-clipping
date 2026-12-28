// Call from the server's final settlement, never the browser event handler.
// Use only verified server facts, never payload claims. production, realVisitor
// and analyticsAllowed must all be true. Exclude own use, probes and tests.
// jobId is the unique logical job across retries. completedAt is ISO UTC.
// outcome is ok for a usable result, error for terminal failure.
// allowance is the free 30-day limit or null for incompatible policies.
// access is the entitlement actually consumed (or reserved on failure).
// costMicros is total actual USD millionths, including failed attempts.
// coveredFrom is the start of continuous, complete accounting for this policy.
// hit is true once per free account reaching the limit in the 30-day period.
// Leave unknown fields null. Do not substitute a price estimate.
export async function recordTrialTask(db, task) {
  if (!task || task.analyticsAllowed !== true || task.production !== true ||
      task.realVisitor !== true || task.probe || task.test || task.sample ||
      !task.projectId || typeof task.jobId !== "string" || !task.jobId.trim() ||
      !["ok","error"].includes(task.outcome)) return false;
  const time = Date.parse(task.completedAt);
  if (!Number.isFinite(time)) return false;
  const bytes = new TextEncoder().encode(JSON.stringify(["trial_task",task.projectId,task.jobId]));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  const id = "evs_" + Array.from(digest.slice(0,8),n=>n.toString(16).padStart(2,"0")).join("");
  const valid = n => Number.isSafeInteger(n) && n >= 0 && n <= 1000000000000;
  // A retry of a logical job whose earlier attempt settled as an error replaces
  // that row (supersedeError): the row must hold the job's final state, not the
  // first attempt's. The failed attempt's own cost is unknown (the provider
  // answered no duration), so once a failed attempt is known to have run, the
  // total including attempts stays unknown and cost_micros stays null. The
  // insert itself stays INSERT-or-IGNORE: replays of an already-settled job
  // change nothing.
  let supersededError = false;
  if (task.supersedeError === true) {
    const del = await db.prepare("DELETE FROM shipsite_events WHERE id = ? AND json_extract(props,'$.outcome') = 'error'").bind(id).run();
    supersededError = (del.meta?.changes || 0) > 0;
  }
  // hit is 1 only the first time the account reaches the free limit: the caller
  // passes the session-verified account's opaque id as accountRef, which is stored
  // in the row's sid column (the same column checkout events store a session id
  // in), and any earlier trial_task row of that account already carrying hit=1
  // downgrades this one to 0 — so "once per account" holds across re-logins.
  let hit = typeof task.hit === "boolean" ? Number(task.hit) : null;
  const accountRef = typeof task.accountRef === "string" ? task.accountRef.trim() : "";
  if (hit === 1 && accountRef) {
    const prior = await db.prepare("SELECT id FROM shipsite_events WHERE name = 'trial_task' AND sid = ? AND json_extract(props,'$.hit') = 1 LIMIT 1").bind(accountRef).first();
    if (prior) hit = 0;
  }
  const props = {
    shipsite_project_id: task.projectId,
    access: ["free","paid"].includes(task.access) ? task.access : "unknown",
    outcome: task.outcome,
    cost_micros: supersededError ? null : (valid(task.costMicros) ? task.costMicros : null),
    allowance: valid(task.allowance) ? task.allowance : null,
    hit,
    covered_from: typeof task.coveredFrom === "string" && Date.parse(task.coveredFrom) <= time ? new Date(task.coveredFrom).toISOString() : null
  };
  await db.prepare("INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES (?,'trial_task','/',?,?,?) ON CONFLICT(id) DO NOTHING")
    .bind(id,JSON.stringify(props),new Date(time).toISOString(),accountRef).run();
  return true;
}
