import { SeoPageView } from "@/components/seo/seo-page";
import { getSeoPage, seoMetadata } from "@/lib/seo-pages";

export const metadata = seoMetadata("harga-wa-gateway");

export default function Page() {
  return <SeoPageView page={getSeoPage("harga-wa-gateway")} />;
}
