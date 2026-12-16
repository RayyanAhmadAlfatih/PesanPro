import { SeoPageView } from "@/components/seo/seo-page";
import { getSeoPage, seoMetadata } from "@/lib/seo-pages";

export const metadata = seoMetadata("alternatif-fonnte");

export default function Page() {
  return <SeoPageView page={getSeoPage("alternatif-fonnte")} />;
}
