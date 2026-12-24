"use client";

// A buy button tells the measurement kit the checkout is starting the moment it
// is pressed (the kit's own funnel counts cta_click once the navigation settles;
// this is the earlier, visitor-side step). The pressed button also shows
// aria-busy while it waits for the payment provider's page.
import { useEffect } from "react";
import { track } from "@/lib/shipsite-events";

const CHECKOUT_PATH = /^\/api\/pay\/checkout\/?$/;

export function CheckoutPress() {
  useEffect(() => {
    const onPress = (event: MouseEvent) => {
      const el = event.target as Element | null;
      const a = el?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      let href = a.getAttribute("href") ?? "";
      let url: URL;
      try { url = new URL(href, location.href); } catch { return; }
      if (!CHECKOUT_PATH.test(url.pathname)) return;
      if (a.closest("[disabled],[aria-disabled=true]")) return;
      const wall = a.closest("[data-shipsite-paywall]");
      const tags: Record<string, string> = {};
      const moment = a.getAttribute("data-shipsite-moment") ?? wall?.getAttribute("data-shipsite-moment");
      if (moment) tags.moment = moment;
      let offer = a.getAttribute("data-shipsite-offer") || url.searchParams.get("offer") || "";
      if (offer) tags.offer_id = offer;
      let plan = a.getAttribute("data-product") || url.searchParams.get("plan") || "";
      if (plan) tags.plan_id = plan;
      if (!tags.offer_id && tags.plan_id) tags.offer_id = tags.plan_id;
      if (a.getAttribute("data-shipsite-variant")) tags.variant = a.getAttribute("data-shipsite-variant") as string;
      track("checkout_start", tags);
      // The funnel opens the provider's page itself, so navigation may take a
      // moment: hold aria-busy until the page goes away or the attempt is over.
      a.setAttribute("aria-busy", "true");
      const clear = () => a.removeAttribute("aria-busy");
      window.addEventListener("pagehide", clear, { once: true });
      window.setTimeout(clear, 35_000);
    };
    window.addEventListener("click", onPress, true);
    return () => window.removeEventListener("click", onPress, true);
  }, []);
  return null;
}
