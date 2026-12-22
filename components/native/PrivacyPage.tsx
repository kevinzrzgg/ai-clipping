import { InnerPage } from "@/components/site/InnerPage";
import type { NativeRouteProps } from "@/components/native/registry";

/** A policy the visitor scans by question: a page index beside the first section, then each section as its copy states it. */
export default function PrivacyPage(props: NativeRouteProps) {
  return <InnerPage {...props} toc />;
}
