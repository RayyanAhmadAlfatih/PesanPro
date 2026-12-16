import { SeoPageView } from "@/components/seo/seo-page";
import { getSeoPage, seoMetadata } from "@/lib/seo-pages";

export const metadata = seoMetadata("notifikasi-google-forms-ke-whatsapp");

export default function Page() {
  return <SeoPageView page={getSeoPage("notifikasi-google-forms-ke-whatsapp")} />;
}
