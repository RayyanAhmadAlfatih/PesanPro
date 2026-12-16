import { SeoPageView } from "@/components/seo/seo-page";
import { getSeoPage, seoMetadata } from "@/lib/seo-pages";

export const metadata = seoMetadata("cara-pasang-notifikasi-whatsapp-wordpress");

export default function Page() {
  return <SeoPageView page={getSeoPage("cara-pasang-notifikasi-whatsapp-wordpress")} />;
}
