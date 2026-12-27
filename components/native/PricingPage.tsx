"use client";

import { useEffect, useMemo, useState } from "react";

import { Closing, Faq, Section, inline } from "@/components/Layout";
import SiteChrome from "@/components/site/SiteChrome";
import { RenderSections, type SectionCopy } from "@/components/site/RenderSections";
import { formatMessage, uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

/** One plan bullet from the approved copy. */
type PlanItem = { title: string; body: string };

/** A call to action from the approved copy: where a tier checks out. */
type Cta = { label: string; href: string; primary?: boolean; product?: string; offer?: string };

type PricingSection = { id: string; title: string; body?: string; items?: PlanItem[] };

/** The money the approved copy states for one plan, parsed once. */
type Fig = {
  monthly: string | null;
  yearly: string | null;
  monthlyEq: string | null;
  savePct: string | null;
  minutes: string | null;
  minutesYearly: string | null;
  intro: string | null;
};

/** One pickable row of the ladder: what it costs, what it gives, where it checks out. */
type Row = {
  id: string;
  tier: string;
  name: string;
  period: "month" | "year";
  price: string;
  per: string;
  minutes: string;
  permin: string;
  cta: Cta;
  fig: Fig;
};

function figures(body: string): Fig {
  const monthly = body.match(/\$([\d.]+) a month/);
  const alt = body.match(/\(\$([\d.]+) a month, save (\d+)%/);
  const yearly = body.match(/\$([\d.]+) billed yearly/);
  const minutes = body.match(/([\d,]+) (?:cloud audio )?minutes a month/);
  const minutesYearly = body.match(/([\d,]+) a month on the yearly plan/);
  const intro = body.match(/\$([\d.]+) for your first month/);
  return {
    monthly: monthly ? monthly[1] : null,
    yearly: yearly ? yearly[1] : null,
    monthlyEq: alt ? `$${alt[1]}` : null,
    savePct: alt ? alt[2] : null,
    minutes: minutes ? minutes[1] : null,
    minutesYearly: minutesYearly ? minutesYearly[1] : null,
    intro: intro ? `$${intro[1]}` : null,
  };
}

const num = (s: string | null) => (s ? Number(s.replace(/,/g, "")) : 0);

/** What one cloud minute costs on a plan: the charge over the minutes it buys in a month. */
function perMinute(fig: Fig, period: "month" | "year") {
  const price = num(fig.monthly) * (period === "year" ? 12 : 1);
  const mins = num(period === "year" ? fig.minutesYearly ?? fig.minutes : fig.minutes);
  return mins > 0 ? `$${(price / mins / 100).toFixed(2)}/min` : "";
}

/**
 * The visitor came to compare what they pay: the entry offer first ($2 the
 * first month), the paid ladder above the free strip, the differences table
 * after, then the way back to the tool.
 */
export default function PricingPage(props: NativeRouteProps) {
  const ui = uiStringsFor(props.config.language);
  const content = props.content;
  const sections = (content.sections ?? []) as PricingSection[];
  const plans = sections.find((s) => s.id === "plans");
  const example = sections.find((s) => s.id === "paid-lane-example");
  const comparison = sections.find((s) => s.id === "comparison");
  const faqIntro = sections.find((s) => s.id === "faq");
  const items = plans?.items ?? [];
  const ctas = (content.ctas ?? []) as Cta[];
  const ctaFor = (product?: string) => ctas.find((c) => c.product === product);

  const creator = items.find((i) => i.title === "Pro");
  const studio = items.find((i) => i.title === "Studio");
  const pack = items.find((i) => i.title !== "Free" && i !== creator && i !== studio);
  const freeItem = items.find((i) => i.title === "Free");
  const freeCta = ctas.find((c) => !c.product);
  const packCta = ctaFor("minutes-300");
  const packPrice = pack?.body.match(/\$([\d.]+)/);
  const updated = (content as unknown as { dateModified?: string }).dateModified;

  const [period, setPeriod] = useState<"month" | "year">("month");
  const [pickedTier, setPickedTier] = useState("creator");
  // A buy click whose checkout could not start comes back here (?checkout=failed,
  // set by the checkout route's browser redirect): say so instead of a silent landing.
  const [checkoutFailed, setCheckoutFailed] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("checkout") === "failed") setCheckoutFailed(true);
  }, []);
  // Checkout recovery: the buyer's explicit one-reminder opt-in, captured here
  // before any checkout starts. The buy link carries remind=1 only while this
  // box is checked; visiting the page or clicking buy alone never stores
  // consent, and the checkbox says the one thing recovery may say — that we
  // can remind once after the buyer agrees, never that anyone was reminded.
  const [remindConsent, setRemindConsent] = useState(false);
  const checkoutHref = (href: string) => (remindConsent ? `${href}${href.includes("?") ? "&" : "?"}remind=1` : href);

  const rows = useMemo<Row[]>(() => {
    const list: Row[] = [];
    if (creator) {
      const f = figures(creator.body);
      const c = ctaFor("creator");
      const cy = ctaFor("creator-annual");
      if (c) list.push({ id: "creator-month", tier: "creator", name: creator.title, period: "month", price: `$${f.monthly}`, per: ui.plansPerMonth, minutes: f.minutes ? formatMessage(ui.plansMinutes, { minutes: f.minutes }) : "", permin: perMinute(f, "month"), cta: c, fig: f });
      if (cy) list.push({ id: "creator-year", tier: "creator", name: formatMessage("{name} yearly", { name: creator.title }), period: "year", price: `$${f.yearly}`, per: ui.plansYearWord, minutes: formatMessage(ui.plansMinutes, { minutes: f.minutesYearly ?? f.minutes ?? "" }), permin: perMinute(f, "year"), cta: cy, fig: f });
    }
    if (studio) {
      const f = figures(studio.body);
      const c = ctaFor("studio");
      const cy = ctaFor("studio-annual");
      if (c) list.push({ id: "studio-month", tier: "studio", name: studio.title, period: "month", price: `$${f.monthly}`, per: ui.plansPerMonth, minutes: f.minutes ? formatMessage(ui.plansMinutes, { minutes: f.minutes }) : "", permin: perMinute(f, "month"), cta: c, fig: f });
      if (cy) list.push({ id: "studio-year", tier: "studio", name: formatMessage("{name} yearly", { name: studio.title }), period: "year", price: `$${f.yearly}`, per: ui.plansYearWord, minutes: formatMessage(ui.plansMinutes, { minutes: f.minutesYearly ?? f.minutes ?? "" }), permin: perMinute(f, "year"), cta: cy, fig: f });
    }
    return list;
  }, [items]);

  const visible = rows.filter((r) => r.period === period);
  const picked = visible.find((r) => r.tier === pickedTier) ?? visible[0] ?? rows[0];
  if (!picked) return null;
  const f = picked.fig;

  // The featured figure: the entry offer on Pro monthly, the monthly
  // equivalent on a yearly pick, the plain monthly price otherwise.
  let big: string;
  let per: string;
  let was: string | null = null;
  let note: string;
  let saving: string | null = null;
  let renew: string;
  if (picked.period === "month" && f.intro) {
    big = f.intro;
    per = ui.plansFirstMonth;
    was = f.monthly ? `$${f.monthly}` : null;
    note = formatMessage(ui.plansThen, { price: `$${f.monthly}` });
    renew = formatMessage(ui.plansRenews, { price: `$${f.monthly}`, period: "month" });
  } else if (picked.period === "year") {
    big = f.monthlyEq ?? `$${f.yearly}`;
    per = ui.plansComparedMonthly;
    note = f.yearly
      ? `${formatMessage(ui.plansBilledYearlyNote, { price: `$${f.yearly}` })}${f.savePct ? `, ${formatMessage(ui.plansSave, { n: f.savePct })}` : ""}`
      : ui.plansResetNote;
    saving = f.monthly && f.yearly ? formatMessage(ui.plansSavesYear, { n: `$${(num(f.monthly) * 12 - num(f.yearly)).toFixed(0)}` }) : null;
    renew = f.yearly ? formatMessage(ui.plansRenews, { price: `$${f.yearly}`, period: "year" }) : "";
  } else {
    big = `$${f.monthly}`;
    per = ui.plansPerMonth;
    note = ui.plansResetNote;
    renew = formatMessage(ui.plansRenews, { price: `$${f.monthly}`, period: "month" });
  }

  const yearSavePct = rows.find((r) => r.period === "year")?.fig.savePct ?? "17";

  return (
    <SiteChrome language={props.config.language} path={props.route.path}>
    <article>
      <section className="inner-head">
        <div className="ss-container">
          <h1>{content.h1}</h1>
          <p className="inner-lead">{inline(content.heroText)}</p>
        </div>
      </section>

      <section id="plans" className="ss-section" aria-labelledby="plans-title">
        <div className="ss-container">
          <h2 id="plans-title">{plans?.title ?? "Plans"}</h2>
          {checkoutFailed ? <p className="plan-checkout-error" role="alert">Payment could not be started just now — nothing was charged. You can try again below.</p> : null}
          {plans?.body ? <p className="ss-lead">{inline(plans.body)}</p> : null}
          {updated ? <p className="plan-updated">{ui.plansLastUpdated} <time dateTime={updated}>{new Date(`${updated}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" })}</time></p> : null}

          <div className="billing-toggle" role="group" aria-label={ui.plansToggleLabel}>
            <button type="button" className="billing-option" aria-pressed={period === "month"} onClick={() => setPeriod("month")}>{ui.plansMonthly}</button>
            <button type="button" className="billing-option" aria-pressed={period === "year"} onClick={() => setPeriod("year")}>
              {ui.plansYearly}
              <span className="billing-save">{formatMessage(ui.plansSave, { n: yearSavePct })}</span>
            </button>
          </div>

          <div className="plan-ladder">
            <div className="ladder-col ladder-sub is-featured">
              {picked.period === "month" && f.intro ? <p className="plan-trial-badge">{ui.plansTrialBadge}</p> : null}
              <p className="plan-figure">
                <strong>{big}</strong>
                <span className="plan-figure-per"> {per}</span>
                {was ? <s className="plan-figure-was">{was}</s> : null}
              </p>
              <p className="plan-figure-note">{note}</p>
              <p className="ladder-terms">
                {saving ? <span className="ladder-saving">{saving}</span> : null}
                <span>{renew}</span>
              </p>
              <p className="ladder-picklabel">{ui.plansSubLabel}</p>
              <ul className="ladder-list" role="radiogroup" aria-label={ui.plansSubLabel}>
                {rows.map((row) => {
                  const active = row.period === period;
                  const isPicked = picked.id === row.id;
                  return (
                    <li key={row.id} hidden={!active}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={isPicked}
                        className={"ladder-row" + (isPicked ? " is-picked" : "")}
                        onClick={() => setPickedTier(row.tier)}
                        data-shipsite-plan-option
                        data-product={row.cta.product}
                      >
                        <span className="ladder-row-name">{row.name}</span>
                        <span className="ladder-row-price">{row.price}<span className="plan-figure-per"> {row.per}</span></span>
                        <span className="ladder-row-meta">{row.minutes}</span>
                        <span className="ladder-row-permin">{row.permin}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <a
                className="clip-primary ladder-buy"
                href={checkoutHref(picked.cta.href)}
                data-shipsite-checkout
                data-product={picked.cta.product}
                data-shipsite-cta
                data-shipsite-paywall
                data-shipsite-moment="page"
                data-shipsite-offer={picked.cta.offer}
              >
                {formatMessage(ui.plansStartPlan, { plan: picked.name })}
              </a>
              <label className="ladder-remind">
                <input
                  type="checkbox"
                  checked={remindConsent}
                  onChange={(event) => setRemindConsent(event.target.checked)}
                />
                <span>If I don't finish paying for a checkout I start here, email me one reminder about it — the only reminder we would ever send.</span>
              </label>
              <p className="ladder-terms">{ui.plansResetNote}</p>
            </div>

            {pack ? (
              <div className="ladder-col">
                <h3>{pack.title}</h3>
                <p className="plan-figure">
                  <strong>{packPrice ? `$${packPrice[1]}` : ""}</strong>
                  <span className="plan-figure-per"> {ui.plansPackOnce}</span>
                </p>
                <p className="plan-figure-note">{ui.plansPackNote}</p>
                {packCta ? (
                  <a
                    className="clip-primary ladder-buy"
                    href={checkoutHref(packCta.href)}
                    data-shipsite-checkout
                    data-product={packCta.product}
                    data-shipsite-cta
                    data-shipsite-paywall
                    data-shipsite-moment="page"
                    data-shipsite-offer={packCta.offer ?? undefined}
                  >
                    {ui.plansBuyPack}
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>

          <p className="plans-portal"><a href="/api/pay/portal" data-shipsite-billing-portal>{ui.billingPortal}</a></p>

          {freeItem ? (
            <div className="ladder-free">
              <h3>{freeItem.title}</h3>
              <p>{freeItem.body}</p>
              {freeCta ? <a className="clip-outline" href={freeCta.href}>{freeCta.label}</a> : null}
            </div>
          ) : null}
        </div>
      </section>

      {example ? <RenderSections sections={[example as SectionCopy]} /> : null}

      {comparison ? <RenderSections sections={[comparison as SectionCopy]} /> : null}

      {content.faq?.length ? (
        <Section id="faq" title={ui.faqTitle}>
          {faqIntro?.body ? <p className="ss-lead">{inline(faqIntro.body)}</p> : null}
          <Faq items={content.faq as ReadonlyArray<{ question: string; answer: string }>} />
        </Section>
      ) : null}

      <Closing
        title={ui.pricingClosingTitle}
        line={ui.pricingClosingLine}
        action={<a className="clip-primary" href="/#start">{ui.backToTool}</a>}
      />
    </article>
    </SiteChrome>
  );
}
