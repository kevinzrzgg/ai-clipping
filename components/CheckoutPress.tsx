"use client";

// A buy press navigates to /api/pay/checkout, and the page can leave before the
// kit's beacon is stored. Post cta_click here, at the press, with the same body
// the kit sends. The checkout route then records checkout_started server-side.
import { useEffect } from "react";

const CHECKOUT_PATH = /^\/api\/pay\/checkout\/?$/;

export function CheckoutPress() {
  useEffect(() => {
    const onPress = (event: MouseEvent) => {
      const a = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      const href = a.getAttribute("href") ?? "";
      let url: URL;
      try { url = new URL(href, location.href); } catch { return; }
      if (!CHECKOUT_PATH.test(url.pathname)) return;
      if (a.closest("[disabled],[aria-disabled=true]")) return;
      const body = JSON.stringify({
        name: "cta_click",
        path: location.pathname,
        props: { label: "buy", plan_id: url.searchParams.get("plan") || "" },
        sid: "",
      });
      if (!navigator.sendBeacon?.("/api/_site/events", new Blob([body], { type: "application/json" }))) {
        void fetch("/api/_site/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
      }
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
