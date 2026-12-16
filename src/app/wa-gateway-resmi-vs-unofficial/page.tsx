import { SeoPageView } from "@/components/seo/seo-page";
import { getSeoPage, seoMetadata } from "@/lib/seo-pages";

export const metadata = seoMetadata("wa-gateway-resmi-vs-unofficial");

export default function Page() {
  return <SeoPageView page={getSeoPage("wa-gateway-resmi-vs-unofficial")} />;
}
