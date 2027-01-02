import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
import TermsPage from "./TermsPage";
import PodcastClipPage from "./PodcastClipPage";
import WhatIsAiClippingPage from "./WhatIsAiClippingPage";
import OpusClipAlternativePage from "./OpusClipAlternativePage";
import BestFreeAiClippingToolPage from "./BestFreeAiClippingToolPage";
import LongVideoToShortVideoAiPage from "./LongVideoToShortVideoAiPage";

// Route table: each entry is one route's own composition. A route the plan
// drops is removed here and its file deleted.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/use-cases/podcast-clip-generator/": PodcastClipPage,
  "/what-is-ai-clipping/": WhatIsAiClippingPage,
  // /ai-clip-maker/ is a guide in the same family as /what-is-ai-clipping/:
  // one content-driven composition (hero, sections, Cards gallery, FAQ,
  // closing) over its own words in content/ai-clip-maker.json.
  "/ai-clip-maker/": WhatIsAiClippingPage,
  // /best-free-ai-clipping-tool/ is a comparison page in the same family:
  // hero, sections, table, FAQ, closing over its own words in
  // content/best-free-ai-clipping-tool.json.
  "/best-free-ai-clipping-tool/": BestFreeAiClippingToolPage,
  // /long-video-to-short-video-ai/ is a guide in the same family: the on-device
  // tool first, then its answer, steps, documented run, limits, free/paid split
  // and links, over its own words in content/long-video-to-short-video-ai.json.
  "/long-video-to-short-video-ai/": LongVideoToShortVideoAiPage,
  "/opus-clip-alternative/": OpusClipAlternativePage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
};
