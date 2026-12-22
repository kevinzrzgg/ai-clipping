"use client";
// The owner's third-party measurement (lib/site-config.json, key
// analyticsTags). Mounted once in app/layout.tsx, it renders nothing: in a
// production build only, a useEffect appends each configured tag to
// document.head and writes the vendor's bootstrap as ordinary code. Preview
// builds (NEXT_PUBLIC_BUILD_ENV !== "production") load nothing, so no tag
// ever reports from a preview. A guard keeps the loaders idempotent, so a
// remount can never add a second copy of a tag.
import { useEffect } from "react";
import { siteConfig } from "../lib/site-config";

type AnalyticsTags = {
  ga4?: string;
  gtm?: string;
  clarity?: string;
  cloudflare?: string;
  plausible?: { src?: string; domain?: string };
};

function addScript(src: string, attributes: Record<string, string> = {}): void {
  const script = document.createElement("script");
  script.src = src;
  script.async = true;
  for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
  document.head.appendChild(script);
}

function loadAnalyticsTags(tags: AnalyticsTags): void {
  const w = window as any;
  if (w.__siteAnalyticsLoaded) return;
  w.__siteAnalyticsLoaded = true;

  // Google Analytics 4.
  if (tags.ga4) {
    w.dataLayer = w.dataLayer || [];
    w.gtag = function () {
      w.dataLayer.push(arguments);
    };
    w.gtag("js", new Date());
    w.gtag("config", tags.ga4);
    addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(tags.ga4)}`);
  }

  // Google Tag Manager.
  if (tags.gtm) {
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    addScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(tags.gtm)}`);
  }

  // Microsoft Clarity.
  if (tags.clarity) {
    w.clarity =
      w.clarity ||
      function () {
        (w.clarity.q = w.clarity.q || []).push(arguments);
      };
    addScript(`https://www.clarity.ms/tag/${encodeURIComponent(tags.clarity)}`);
  }

  // Cloudflare Web Analytics.
  if (tags.cloudflare) {
    addScript("https://static.cloudflareinsights.com/beacon.min.js", {
      "data-cf-beacon": JSON.stringify({ token: tags.cloudflare }),
    });
  }

  // Plausible: the loader address comes from the config, never written here.
  if (tags.plausible?.src) {
    let https = false;
    try {
      https = new URL(tags.plausible.src).protocol === "https:";
    } catch {
      https = false;
    }
    if (https) {
      const attributes: Record<string, string> = { defer: "true" };
      if (tags.plausible.domain) attributes["data-domain"] = tags.plausible.domain;
      addScript(tags.plausible.src, attributes);
    }
  }
}

export function AnalyticsTags(): null {
  useEffect(() => {
    const tags = siteConfig.analyticsTags as AnalyticsTags | undefined;
    if (!tags || process.env.NEXT_PUBLIC_BUILD_ENV !== "production") return;
    loadAnalyticsTags(tags);
  }, []);
  return null;
}
