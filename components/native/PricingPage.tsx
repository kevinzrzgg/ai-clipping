import { Section } from "@/components/Layout";
import { InnerPage } from "@/components/site/InnerPage";
import { RenderSections, type SectionCopy } from "@/components/site/RenderSections";
import { uiStringsFor } from "@/lib/ui-strings";
import type { NativeRouteProps } from "@/components/native/registry";

/** Reads the price, the yearly price and the one-time price from the approved plan copy, so the cards never drift from it. */
export function planFigures(body: string) {
  const monthly = body.match(/\$(\d+) a month/);
  const yearly = body.match(/\$(\d+) a month[^.;]*?save (\d+)%/);
  const once = body.match(/\$(\d+) once/);
  const minutes = body.match(/(\d[\d,]*) (?:cloud )?minutes/);
  return {
    monthly: monthly ? Number(monthly[1]) : null,
    yearlyMonthly: yearly ? Number(yearly[1]) : null,
    save: yearly ? Number(yearly[2]) : null,
    once: once ? Number(once[1]) : null,
    minutes: minutes ? minutes[1] : null,
  };
}

/** A pricing page: what the visitor gets on each plan first, the numbers side by side, then the questions. */
export default function PricingPage({ content, sections: _sections, ...rest }: NativeRouteProps & { sections?: unknown }) {
  const props = { ...rest, content } as NativeRouteProps;
  const ui = uiStringsFor(props.config.language);
  const plans = ((content.sections ?? []) as SectionCopy[]).find((section) => section.id === "plans");
  const items = (plans?.items ?? []).map((item) => {
    const copy = typeof item === "string"
      ? { title: "", body: item }
      : (item as { title?: string; body?: string; price?: number; priceAlt?: number; save?: number; once?: number });
    const figures = planFigures(copy.body ?? "");
    // The numbers live in the card header alone; the body copy never repeats them.
    return {
      title: copy.title ?? "",
      body: copy.body ?? "",
      monthly: copy.price ?? figures.monthly,
      yearlyMonthly: copy.priceAlt ?? figures.yearlyMonthly,
      save: copy.save ?? figures.save,
      once: copy.once ?? figures.once,
      minutes: figures.minutes,
    };
  });
  const [free, ...paid] = items;
  return (
    <InnerPage {...props} own={["plans"]} closingTitle={ui.pricingClosingTitle} closingLine={ui.pricingClosingLine}>
      <Section id="plans" title={plans?.title} lead={plans?.body}>
        <div className="plan-grid">
          {free ? (
            <article className="plan-card" data-shipsite-plan="free">
              <h3>{free.title}</h3>
              <p className="plan-price">$0</p>
              <p className="plan-body">{free.body}</p>
              <a className="clip-primary" href="/">{ui.plansFreeAction}</a>
            </article>
          ) : null}
          {paid.map((plan) => (
            <article className="plan-card" data-shipsite-plan={plan.title.toLowerCase()} key={plan.title}>
              <h3>{plan.title}</h3>
              <p className="plan-price">
                {plan.once ? (
                  <>${plan.once}<span>{ui.plansOnce}</span></>
                ) : (
                  <>${plan.monthly ?? plan.once}<span>{ui.plansPerMonth}</span></>
                )}
              </p>
              {plan.yearlyMonthly ? (
                <p className="plan-alt">${plan.yearlyMonthly}{ui.plansPerMonth} {ui.plansBilledYearly}{plan.save ? ` · ${plan.save}%` : ""}</p>
              ) : null}
              <p className="plan-body">{plan.body}</p>
            </article>
          ))}
        </div>
        <p className="plan-note">{ui.plansSalesPaused}</p>
      </Section>
    </InnerPage>
  );
}
