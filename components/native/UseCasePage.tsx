import { InnerPage } from "@/components/site/InnerPage";
import type { NativeRouteProps } from "@/components/native/registry";

/**
 * A use-case guide: the same words the copy froze, in the site's inner-page
 * family (head, "on this page", sections, FAQ, the way back to the tool).
 */
export default function UseCasePage(props: NativeRouteProps) {
  return <InnerPage {...props} toc />;
}
