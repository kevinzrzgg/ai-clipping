import { InnerPage } from "@/components/site/InnerPage";
import type { NativeRouteProps } from "@/components/native/registry";

/** The buyer's question in order: what refunds cover, how to ask, what happens to unused minutes. */
export default function RefundPage(props: NativeRouteProps) {
  return <InnerPage {...props} toc />;
}
