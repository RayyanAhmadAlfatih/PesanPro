import { SeoPageView } from "@/components/seo/seo-page";
import { getSeoPage, seoMetadata } from "@/lib/seo-pages";

export const metadata = seoMetadata("alternatif-wablas");

export default function Page() {
  return <SeoPageView page={getSeoPage("alternatif-wablas")} />;
}
