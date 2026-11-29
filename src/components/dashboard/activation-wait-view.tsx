import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { MessageCircle } from "lucide-react";
import { RefreshStatusButton } from "@/components/dashboard/refresh-status-button";
import { parseUserWhatsapp } from "@/lib/whatsapp-number";
import { formatAccountHolderDisplay } from "@/lib/bank-list";

/** Satu-satunya halaman yang dilihat tenant selama bukti pembayarannya belum diputuskan admin. */
export function ActivationWaitView({
  planName,
  amountLabel,
  cycleLabel,
  bank,
  supportWhatsapp,
}: {
  planName: string;
  amountLabel: string;
  cycleLabel: string;
  bank: { bankName: string; accountNumber: string; accountHolder: string } | null;
  supportWhatsapp: string;
}) {
  const support = parseUserWhatsapp(supportWhatsapp);
  return (
    <div className="space-y-6">
      <header className="pp-page-head">
        <div>
          <span className="pp-eyebrow">Status pembayaran</span>
          <h1 className="pp-page-title">Terima kasih sudah membeli paket {planName}!</h1>
          <p className="pp-page-description">
            Mohon tunggu, admin sedang memeriksa bukti pembayaran Anda. Tinggal di halaman ini sampai
            pemeriksaan selesai; dashboard utama terbuka sendiri begitu admin menyetujui pembayaran Anda.
          </p>
        </div>
      </header>

      <Card className="border-[var(--pp-ink)] bg-[var(--pp-highlight)]/25">
        <CardContent className="space-y-4 p-5">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Paket</dt>
              <dd className="font-semibold">{planName}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted-foreground">Total bayar</dt>
              <dd className="text-right font-semibold tabular-nums">
                {amountLabel} · {cycleLabel}
              </dd>
            </div>
            {bank ? (
              <div className="flex justify-between gap-3">
                <dt className="text-muted-foreground">Rekening tujuan</dt>
                <dd className="text-right font-semibold">
                  {bank.bankName} {bank.accountNumber.replace(/(\d{4})(?=\d)/g, "$1 ")}{" "}{formatAccountHolderDisplay(bank.accountHolder)}
                </dd>
              </div>
            ) : null}
          </dl>
          <p className="text-sm text-muted-foreground">
            Anda tidak perlu mengirim bukti lagi. Kalau pemeriksaan terasa lama, tanya admin lewat
            WhatsApp atau klik Perbarui status untuk mengecek ulang.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            {support.ok ? (
              <Button asChild className="w-full sm:w-auto">
                <a href={`https://wa.me/${support.normalized}`} target="_blank" rel="noreferrer">
                  <MessageCircle className="mr-2 h-4 w-4" aria-hidden="true" />
                  Tanya admin lewat WhatsApp
                </a>
              </Button>
            ) : null}
            <RefreshStatusButton />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
