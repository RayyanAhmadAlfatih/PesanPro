import { SeoPageView } from "@/components/seo/seo-page";
import { getSeoPage, seoMetadata } from "@/lib/seo-pages";

export const metadata = seoMetadata("balasan-otomatis-whatsapp-kata-kunci");

export default function Page() {
  return <SeoPageView page={getSeoPage("balasan-otomatis-whatsapp-kata-kunci")} />;
}
