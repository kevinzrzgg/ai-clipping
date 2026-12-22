import { InnerPage } from "@/components/site/InnerPage";
import type { NativeRouteProps } from "@/components/native/registry";

/** A guide the visitor reads before trying the tool: a page index beside the first section, then each section as its copy states it. */
export default function FreeAiClipMakerGuidePage(props: NativeRouteProps) {
  return <InnerPage {...props} toc />;
}
