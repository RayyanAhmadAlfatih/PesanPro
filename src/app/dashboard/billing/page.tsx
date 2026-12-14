"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Copy,
  CreditCard,
  FileUp,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Clock3,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isCommercialFeatureVisible } from "@/lib/access-policy";
import { losesRemainingTrialOnFirstPayment, subscriptionStatusView } from "@/lib/billing-status";
import { cn } from "@/lib/utils";
import { BankAccountPicker, type BankAccountOption } from "@/components/payment/bank-account-picker";
import { parseUserWhatsapp } from "@/lib/whatsapp-number";

interface BillingSummary {
  role: string;
  status: string;
  startsAt?: string;
  endsAt?: string | null;
  graceEndsAt?: string | null;
  trialEndsAt?: string | null;
  trialDeniedAt?: string | null;
  // Nomor WA kontak user sendiri (F1.1). Null/empty berarti belum tersimpan,
  // maka checkout memintanya dengan validasi yang sama seperti pendaftaran.
  whatsappNumber?: string | null;
  plan: {
    // Null untuk SuperAdmin: tidak ada paket berbayar yang bisa diperpanjang.
    id?: string | null;
    code: string;
    name: string;
    unlimited: boolean;
    priceMonthly?: string | null;
    priceYearly?: string | null;
  };
  renewal?: {
    monthly: string | null;
    yearly: string | null;
    locked: boolean;
    billingCycle: string;
  };
  entitlements: Array<{ feature: string; enabled: boolean; limit: string | null }>;
  usage: Array<{ feature: string; consumed: string; reserved: string; periodEnd: string }>;
}

interface AvailablePlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  listMonthly: string | null;
  listYearly: string | null;
  priceMonthly: string | null;
  priceYearly: string | null;
  discountMonthly: string;
  discountYearly: string;
  promo: { id: string; name: string; kind: string; percent: string | null } | null;
  renewalLocked: boolean;
  currency: string;
  entitlements: Array<{ feature: string; enabled: boolean; limitValue: string | null }>;
}

interface PurchaseQuote {
  plan: { id: string; code: string; name: string; currency: string };
  cycle: "MONTHLY" | "YEARLY";
  listMonthlyPrice: string | null;
  listYearlyPrice: string | null;
  baseAmount: string;
  discountAmount: string;
  amount: string;
  firstPurchase: boolean;
  promo: { id: string; name: string; kind: string; percent: string | null; code: string | null } | null;
}

interface PaymentSubmission {
  id: string;
  amount: string;
  billingCycle: string;
  currency: string;
  reference: string | null;
  proofUrl: string | null;
  status: string;
  reviewNote?: string | null;
  createdAt: string;
  plan: { code: string; name: string } | null;
}

interface PaymentMethods {
  manual: { enabled: boolean; ready: boolean; label: string };
  midtrans: { enabled: boolean; ready: boolean; label: string };
  anyReady: boolean;
}

interface PaymentInfo {
  note: string;
  accounts: BankAccountOption[];
  methods: PaymentMethods;
  ready: boolean;
}

const FEATURE_LABELS: Record<string, string> = {
  API_ACCESS: "Akses API untuk developer",
  API_KEYS: "Kunci API untuk developer",
  DEVICES: "Nomor WhatsApp",
  MESSAGES_MONTHLY: "Pesan per bulan",
  API_REQUESTS_MONTHLY: "Permintaan API per bulan",
  SCHEDULED_MESSAGES: "Pesan terjadwal",
  BROADCASTS_MONTHLY: "Broadcast per bulan",
  BROADCAST_RECIPIENTS_PER_BATCH: "Penerima per broadcast",
  BROADCAST_MIN_DELAY_MS: "Jeda antar pesan",
  CAMPAIGNS_MONTHLY: "Kampanye per bulan",
  AUTOREPLY_RULES: "Balasan otomatis",
  WEBHOOKS: "Webhook, notifikasi ke sistem lain",
  API_REQUESTS_PER_MINUTE: "Permintaan API per menit",
};

const USAGE_ROWS = [
  { feature: "MESSAGES_MONTHLY", label: "Pesan terkirim" },
  { feature: "BROADCASTS_MONTHLY", label: "Broadcast" },
] as const;

const PLAN_TAGLINES: Record<string, string> = {
  STARTER: "Untuk usaha yang baru mulai.",
  BISNIS: "Untuk toko yang makin ramai.",
  PRO: "Untuk tim dengan banyak nomor.",
};

const PAYMENT_STATUS: Record<string, { label: string; note: string; tone: string }> = {
  PENDING: {
    label: "Menunggu pemeriksaan",
    note: "Admin sedang memeriksa bukti Anda.",
    tone: "bg-[var(--pp-highlight)] text-[var(--pp-ink)]",
  },
  APPROVED: {
    label: "Disetujui",
    note: "Pembayaran diterima dan paket sudah aktif.",
    tone: "bg-[var(--pp-mint)] text-[var(--pp-ink)]",
  },
  REJECTED: {
    label: "Ditolak",
    note: "Perbaiki sesuai catatan admin, lalu kirim ulang.",
    tone: "border-[var(--pp-danger)] bg-[var(--pp-danger)] text-white",
  },
  CANCELLED: {
    label: "Dibatalkan",
    note: "Pembayaran ini dibatalkan.",
    tone: "bg-[var(--pp-blush)] text-[var(--pp-ink)]",
  },
};

function formatRupiah(value: string | number | null | undefined) {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return "Belum ditentukan";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatNumber(value: string | number | null | undefined) {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return "0";
  return new Intl.NumberFormat("id-ID").format(amount);
}

function formatBytes(value: string | number | null | undefined) {
  const bytes = Number(value ?? 0);
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${Number((mb / 1024).toFixed(1))} GB`;
  if (mb >= 1) return `${Number(mb.toFixed(1))} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function formatDate(value?: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatFeatureValue(feature: string, value: string | null) {
  if (value === null) return "Tanpa batas";
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0) return "Tidak termasuk";
  if (feature === "BROADCAST_MIN_DELAY_MS") return `${Math.round(amount / 1000)} detik`;
  return formatNumber(amount);
}

function formatUsageValue(_feature: string, value: number) {
  return formatNumber(value);
}

function planTagline(plan: AvailablePlan) {
  return PLAN_TAGLINES[plan.code] ?? plan.description ?? "Paket langganan PesanPro.";
}

function planHighlights(plan: AvailablePlan) {
  const get = (feature: string) =>
    plan.entitlements.find((item) => item.feature === feature && item.enabled);
  const highlights: string[] = [];

  const devices = get("DEVICES");
  if (devices?.limitValue) highlights.push(`${formatNumber(devices.limitValue)} nomor WhatsApp`);

  const messages = get("MESSAGES_MONTHLY");
  if (messages?.limitValue) highlights.push(`${formatNumber(messages.limitValue)} pesan per bulan`);

  const broadcasts = get("BROADCASTS_MONTHLY");
  if (broadcasts?.limitValue) highlights.push(`${formatNumber(broadcasts.limitValue)} broadcast per bulan`);

  const recipients = get("BROADCAST_RECIPIENTS_PER_BATCH");
  if (recipients?.limitValue) highlights.push(`${formatNumber(recipients.limitValue)} penerima per broadcast`);

  const autoReply = get("AUTOREPLY_RULES");
  if (autoReply) {
    highlights.push(autoReply.limitValue === null
      ? "Balasan otomatis tanpa batas"
      : `${formatNumber(autoReply.limitValue)} balasan otomatis`);
  }

  return highlights.length > 0 ? highlights : ["Semua fitur utama tersedia."];
}

function yearlySaving(plan: AvailablePlan) {
  const monthly = Number(plan.priceMonthly ?? 0);
  const yearly = Number(plan.priceYearly ?? 0);
  if (monthly <= 0 || yearly <= 0) return null;
  const fullYear = monthly * 12;
  if (yearly >= fullYear) return null;
  return fullYear - yearly;
}

function subscriptionStatus(billing: BillingSummary | null) {
  // Delegates to the shared status mapping so the dashboard Ringkasan and this
  // page always show the same label for the same billing state.
  return subscriptionStatusView(
    billing
      ? { status: billing.status, plan: billing.plan, trialDenied: Boolean(billing.trialDeniedAt) }
      : null,
  );
}

function paymentStatus(status: string) {
  return PAYMENT_STATUS[status] ?? {
    label: status,
    note: "",
    tone: "bg-[var(--pp-paper)] text-[var(--pp-ink)]",
  };
}

function cycleLabel(cycle: string) {
  return cycle === "YEARLY" ? "12 bulan" : "1 bulan";
}

export default function BillingPage() {
  const [billing, setBilling] = useState<BillingSummary | null>(null);
  const [plans, setPlans] = useState<AvailablePlan[]>([]);
  const [payments, setPayments] = useState<PaymentSubmission[]>([]);
  const [paymentInfo, setPaymentInfo] = useState<PaymentInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [paymentPlanId, setPaymentPlanId] = useState("");
  const [paymentCycle, setPaymentCycle] = useState<"MONTHLY" | "YEARLY">("MONTHLY");
  const [paymentReference, setPaymentReference] = useState("");
  const [paymentProof, setPaymentProof] = useState<File | null>(null);
  const [proofInputKey, setProofInputKey] = useState(0);
  const [paymentBankAccountId, setPaymentBankAccountId] = useState("");
  const [paymentWhatsapp, setPaymentWhatsapp] = useState("");
  const [voucherCode, setVoucherCode] = useState("");
  const [quote, setQuote] = useState<PurchaseQuote | null>(null);
  const [quoteError, setQuoteError] = useState("");
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [supportWhatsapp, setSupportWhatsapp] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [billingResponse, planResponse, paymentResponse, onboardingResponse] = await Promise.all([
        fetch("/api/billing/summary", { cache: "no-store" }),
        fetch("/api/plans", { cache: "no-store" }),
        fetch("/api/payment-verifications", { cache: "no-store" }),
        fetch("/api/public/onboarding", { cache: "no-store" })
          .then(async (response) => {
            if (!response.ok) return null;
            const payload = await response.json() as { data?: { payment?: PaymentInfo; supportWhatsapp?: string } };
            return payload.data ? { payment: payload.data.payment ?? null, supportWhatsapp: payload.data.supportWhatsapp ?? "" } : null;
          })
          .catch(() => null),
      ]);
      if (!billingResponse.ok && billingResponse.status !== 404) {
        throw new Error("Data tagihan tidak bisa dimuat.");
      }
      const summary = billingResponse.ok
        ? ((await billingResponse.json()).data as BillingSummary | null)
        : null;
      setBilling(summary ? {
        ...summary,
        entitlements: summary.entitlements.filter((item) => isCommercialFeatureVisible(item.feature)),
        usage: summary.usage.filter((item) => isCommercialFeatureVisible(item.feature)),
      } : null);
      setPaymentInfo(onboardingResponse?.payment ?? null);
      setSupportWhatsapp(onboardingResponse?.supportWhatsapp ?? "");
      // Preselect rekening utama supaya user tidak harus memilih kalau cuma
      // ada satu rekening.
      const accounts = onboardingResponse?.payment?.accounts ?? [];
      if (accounts.length > 0) {
        setPaymentBankAccountId((current) =>
          current && accounts.some((account) => account.id === current)
            ? current
            : (accounts.find((account) => account.isDefault) ?? accounts[0]).id,
        );
      }
      if (planResponse.ok) {
        const planList = ((await planResponse.json()).data ?? []) as AvailablePlan[];
        setPlans(planList);
        // Dukungan tautan "langsung bayar" dari pendaftaran: ?plan=KODE_PAKET.
        setPaymentPlanId((current) => {
          if (current) return current;
          const planCode = new URLSearchParams(window.location.search).get("plan");
          const matched = planCode
            ? planList.find((plan) => plan.code.toLowerCase() === planCode.toLowerCase())
            : null;
          return matched?.id ?? current;
        });
      }
      // Nomor WhatsApp selalu diisi saat kirim bukti; prefilled dari profil.
      setPaymentWhatsapp((current) => current || summary?.whatsappNumber || "");
      if (paymentResponse.ok) setPayments((await paymentResponse.json()).data ?? []);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Data tagihan tidak bisa dimuat.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  // Server tetap menghitung ulang saat submit; kutipan ini hanya untuk
  // menampilkan harga promo/voucher sebelum user transfer.
  useEffect(() => {
    if (!paymentPlanId) {
      setQuote(null);
      setQuoteError("");
      setQuoteLoading(false);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setQuoteLoading(true);
      try {
        const params = new URLSearchParams({ planId: paymentPlanId, cycle: paymentCycle });
        if (voucherCode.trim()) params.set("voucher", voucherCode.trim());
        const response = await fetch(`/api/payment-verifications/quote?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const body = await response.json();
        if (!response.ok) throw new Error(body.error ?? "Harga promo tidak bisa dihitung.");
        setQuote(body.data as PurchaseQuote);
        setQuoteError("");
      } catch (error) {
        if (controller.signal.aborted) return;
        setQuote(null);
        setQuoteError(error instanceof Error ? error.message : "Harga promo tidak bisa dihitung.");
      } finally {
        if (!controller.signal.aborted) setQuoteLoading(false);
      }
    }, 350);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [paymentPlanId, paymentCycle, voucherCode]);

  const submitPayment = async () => {
    setSubmitting(true);
    try {
      const form = new FormData();
      form.set("planId", paymentPlanId);
      form.set("billingCycle", paymentCycle);
      form.set("reference", paymentReference);
      if (voucherCode.trim()) form.set("voucherCode", voucherCode.trim());
      if (paymentBankAccountId) form.set("bankAccountId", paymentBankAccountId);
      // Nomor WhatsApp wajib di setiap pengiriman bukti (keputusan pemilik
      // 12 Des 2026); server memvalidasi dengan aturan yang sama seperti
      // pendaftaran dan memperbarui nomor profil.
      form.set("whatsappNumber", paymentWhatsapp.trim());
      if (paymentProof) form.set("proof", paymentProof);
      const response = await fetch("/api/payment-verifications", {
        method: "POST",
        body: form,
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Bukti pembayaran gagal dikirim.");
      toast.success("Bukti pembayaran terkirim. Statusnya muncul di riwayat pembayaran.");
      setPaymentPlanId("");
      setPaymentReference("");
      setPaymentProof(null);
      setVoucherCode("");
      setQuote(null);
      setProofInputKey((current) => current + 1);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Bukti pembayaran gagal dikirim.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" aria-label="Memuat data tagihan" />
      </div>
    );
  }

  const usageMap = new Map(billing?.usage.map((item) => [item.feature, item]));
  const status = subscriptionStatus(billing);
  const losesTrial = losesRemainingTrialOnFirstPayment(
    billing ? { status: billing.status, plan: billing.plan, trialDenied: Boolean(billing.trialDeniedAt) } : null,
  );
  const pendingPlan = billing?.plan.code === "PENDING";
  // Hanya akun berbayar yang sedang berjalan yang bisa memperpanjang paket yang
  // sama. Tanpa ini, tombol akan menawarkan perpanjangan ke akun PENDING.
  const canRenew = Boolean(
    billing?.plan.id
    && !pendingPlan
    && billing.role !== "SUPERADMIN",
  );

  const selectedPlan = plans.find((plan) => plan.id === paymentPlanId) ?? null;
  const selectedSaving = selectedPlan ? yearlySaving(selectedPlan) : null;
  const pendingPayment = payments.find((payment) => payment.status === "PENDING") ?? null;
  const activeQuote = quote && selectedPlan && quote.plan.id === selectedPlan.id && quote.cycle === paymentCycle
    ? quote
    : null;
  let paymentAmount = "";
  if (activeQuote) {
    paymentAmount = activeQuote.amount;
  } else if (selectedPlan) {
    paymentAmount = (paymentCycle === "YEARLY" ? selectedPlan.priceYearly : selectedPlan.priceMonthly) ?? "";
  }
  const paymentAmountMissing = selectedPlan !== null && paymentAmount === "";
  const paymentDiscount = activeQuote ? Number(activeQuote.discountAmount) : 0;
  const paymentListPrice = activeQuote
    ? (paymentCycle === "YEARLY" ? activeQuote.listYearlyPrice : activeQuote.listMonthlyPrice)
    : null;
  const proofTooLarge = paymentProof !== null && paymentProof.size > 5 * 1024 * 1024;
  const referenceReady = paymentReference.trim().length >= 3;
  // F1.4: transfer manual hanya tersedia saat saklar Manual AKTIF dan ada
  // rekening aktif. Midtrans (Fase 2) tidak pernah siap di PR ini.
  const manualReady = Boolean(paymentInfo?.methods.manual.ready);
  // Keputusan pemilik 12 Des 2026: nomor WhatsApp wajib di setiap pengiriman
  // bukti, bukan hanya saat profil belum punya nomor. Nomornya ikut diperbarui
  // setiap kali bukti dikirim supaya admin selalu punya kontak yang aktif.
  const whatsapp = parseUserWhatsapp(paymentWhatsapp);
  const whatsappOk = whatsapp.ok;
  const whatsappTouched = paymentWhatsapp.length > 0;
  const formReady = Boolean(
    manualReady &&
    paymentPlanId &&
    !paymentAmountMissing &&
    paymentBankAccountId &&
    referenceReady &&
    Boolean(paymentProof) &&
    !proofTooLarge &&
    whatsappOk &&
    !quoteError &&
    !pendingPayment,
  );

  const requirements = [
    { done: Boolean(paymentPlanId), label: "Paket sudah dipilih" },
    { done: Boolean(paymentBankAccountId) && manualReady, label: "Rekening tujuan sudah dipilih" },
    { done: whatsappOk, label: "Nomor WhatsApp untuk konfirmasi sudah diisi" },
    { done: referenceReady, label: "Nama pengirim atau kode referensi sudah diisi" },
    { done: Boolean(paymentProof) && !proofTooLarge, label: "Bukti transfer sudah dilampirkan, maksimal 5 MB" },
  ];

  const usageRows = USAGE_ROWS.flatMap((row) => {
    const entitlement = billing?.entitlements.find((item) => item.feature === row.feature && item.enabled);
    if (!entitlement) return [];
    const usage = usageMap.get(row.feature);
    const used = Number(usage?.consumed ?? 0) + Number(usage?.reserved ?? 0);
    const limit = entitlement.limit === null ? null : Number(entitlement.limit);
    return [{ ...row, used, limit }];
  });

  const copyAmount = async () => {
    if (!paymentAmount) return;
    try {
      await navigator.clipboard.writeText(String(Number(paymentAmount)));
      toast.success("Nominal disalin.");
    } catch {
      toast.error("Nominal tidak bisa disalin. Tulis manual dari angka di atas.");
    }
  };

  // Salin nomor rekening kini ditangani BankAccountPicker per rekening.

  const selectPlan = (planId: string) => {
    setPaymentPlanId(planId);
    window.setTimeout(() => {
      document.getElementById("form-pembayaran")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  };

  // Perpanjangan memakai id paket yang sedang aktif, bukan pilihan dari daftar,
  // supaya server mengenali "paket sama" lalu memakai harga terkunci dan
  // menambah masa dari tanggal berakhir yang sekarang.
  const startRenewal = () => {
    const planId = billing?.plan.id;
    if (!planId) return;
    // Voucher hanya untuk pembelian pertama: dibersihkan supaya perpanjangan
    // tidak memakai kode lama dan ditolak server.
    setVoucherCode("");
    setPaymentPlanId(planId);
    setPaymentCycle(billing?.renewal?.billingCycle === "YEARLY" ? "YEARLY" : "MONTHLY");
    window.setTimeout(() => {
      document.getElementById("form-pembayaran")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  };

  return (
    <div className="space-y-8 p-4 md:p-8">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-semibold text-[var(--pp-muted)]">Langganan</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Tagihan</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[var(--pp-muted)]">
            Lihat paket yang sedang dipakai, sisa kuota, dan kirim bukti pembayaran. Status di halaman ini selalu mengikuti data terbaru.
          </p>
        </div>
        <Button variant="outline" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" />
          Muat ulang
        </Button>
      </header>

      <div className="grid gap-4 lg:grid-cols-[0.85fr_1.15fr]">
        <Card className={cn("shadow-none", status.surface)}>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <CreditCard className="h-7 w-7 text-[var(--pp-ink)]" aria-hidden="true" />
              <Badge className={status.tone}>{status.label}</Badge>
            </div>
            <CardTitle className="mt-2 text-2xl">
              {pendingPlan ? "Belum ada paket aktif" : billing?.plan.name ?? "Belum ada paket"}
            </CardTitle>
            <CardDescription className="text-[var(--pp-ink)]/80">{status.note}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {billing?.endsAt && billing.status === "ACTIVE" && !pendingPlan ? (
              <p>
                Berlaku sampai <strong>{formatDate(billing.endsAt)}</strong>.
              </p>
            ) : null}
            {billing?.graceEndsAt && billing.status === "GRACE_PERIOD" ? (
              <p>
                Masa tenggang sampai <strong>{formatDate(billing.graceEndsAt)}</strong>.
              </p>
            ) : null}
            {pendingPlan ? (
              <p className="text-[var(--pp-ink)]/80">
                Pengiriman, balasan otomatis, webhook, dan unggah media aktif setelah pembayaran disetujui.
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              {/* Perpanjangan hanya masuk akal kalau sudah ada paket berbayar
                  yang berjalan. Akun PENDING dan SuperAdmin memakai alur lain. */}
              {canRenew ? (
                <Button size="sm" className="min-h-11" onClick={startRenewal}>
                  Perpanjang paket ini
                </Button>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                className="min-h-11"
                onClick={() => document.getElementById("pilih-paket")?.scrollIntoView({ behavior: "smooth", block: "start" })}
              >
                Lihat pilihan paket
              </Button>
            </div>
            {canRenew ? (
              <p className="text-xs leading-relaxed text-[var(--pp-muted)]">
                Perpanjangan memakai harga paket Anda yang terkunci, dan masa aktif ditambahkan dari tanggal berakhir sekarang. Sisa hari yang sudah dibayar tidak hangus.
              </p>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pemakaian periode ini</CardTitle>
            <CardDescription>
              Dihitung sejak paket aktif, bukan awal bulan kalender. Angka diperbarui otomatis.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {pendingPlan || usageRows.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[var(--pp-line)] bg-[var(--pp-paper)] p-4">
                <p className="font-semibold">Belum ada pemakaian</p>
                <p className="mt-1 text-sm text-[var(--pp-muted)]">
                  Setelah paket aktif dan Anda mulai mengirim pesan, angka pemakaian muncul di sini.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {(() => {
                  const overQuotaRows = usageRows.filter((row): row is typeof row & { limit: number } => row.limit !== null && row.used > row.limit);
                  if (overQuotaRows.length === 0) return null;
                  return (
                    <div role="alert" className="rounded-lg border border-[var(--pp-danger)] bg-[var(--pp-blush)] p-4">
                      <p className="font-semibold">Pemakaian sudah melewati batas paket</p>
                      <p className="mt-1 text-sm text-[var(--pp-muted)]">
                        {overQuotaRows
                          .map((row) => `${row.label} terpakai ${formatUsageValue(row.feature, row.used)} dari batas ${formatUsageValue(row.feature, row.limit)}`)
                          .join(", ")}
                        . Upload media baru akan ditolak sampai pemakaian kembali di bawah batas — hapus media yang tidak terpakai di dashboard, atau upgrade paket. Pesan yang sudah terkirim tidak terpengaruh, dan tidak ada data lama yang dihapus otomatis.
                      </p>
                    </div>
                  );
                })()}
                {usageRows.map((row) => {
                  const percent = row.limit && row.limit > 0
                    ? Math.min(100, Math.round((row.used / row.limit) * 100))
                    : null;
                  const barTone = percent === null
                    ? "bg-[var(--pp-ink)]"
                    : percent >= 100
                      ? "bg-[var(--pp-danger)]"
                      : percent >= 80
                        ? "bg-[var(--pp-terracotta)]"
                        : "bg-[var(--pp-ink)]";
                  return (
                    <div key={row.feature}>
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium">{row.label}</span>
                        <span className="tabular-nums text-[var(--pp-muted)]">
                          {formatUsageValue(row.feature, row.used)}
                          {" / "}
                          {row.limit === null ? "Tanpa batas" : formatUsageValue(row.feature, row.limit)}
                        </span>
                      </div>
                      {percent !== null ? (
                        <div
                          className="mt-2 h-2 overflow-hidden rounded-full bg-[var(--pp-line)]/40"
                          role="progressbar"
                          aria-label={`${row.label} terpakai ${percent} persen`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={percent}
                        >
                          <div className={cn("h-full rounded-full", barTone)} style={{ width: `${percent}%` }} />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}

            <details className="rounded-lg border border-[var(--pp-line)] bg-[var(--pp-white)]">
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
                Lihat semua batas paket
              </summary>
              <div className="grid gap-x-6 gap-y-2 border-t border-[var(--pp-line)] px-4 py-3 sm:grid-cols-2">
                {(billing?.entitlements ?? [])
                  .filter((item) => item.feature !== "CAMPAIGNS_MONTHLY")
                  .map((item) => (
                    <div key={item.feature} className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="text-[var(--pp-muted)]">{FEATURE_LABELS[item.feature] ?? item.feature}</span>
                      <span className="shrink-0 font-medium tabular-nums">
                        {item.enabled ? formatFeatureValue(item.feature, item.limit) : "Tidak termasuk"}
                      </span>
                    </div>
                  ))}
              </div>
            </details>
          </CardContent>
        </Card>
      </div>

      {billing?.role !== "SUPERADMIN" ? (
        <>
          <section id="pilih-paket" className="scroll-mt-24">
            <div className="flex flex-col gap-2">
              <h2 className="text-xl font-semibold">Pilih paket</h2>
              <p className="max-w-2xl text-sm leading-relaxed text-[var(--pp-muted)]">
                Semua paket mendapat fitur yang sama. Bedanya di jumlah nomor WhatsApp, pesan per bulan, dan batas pemakaian. Pilih yang paling dekat dengan kebutuhan Anda.
              </p>
            </div>

            {plans.length === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-[var(--pp-line)] p-6 text-center">
                <p className="font-semibold">Paket belum bisa dimuat</p>
                <p className="mt-1 text-sm text-[var(--pp-muted)]">Klik Muat ulang. Kalau tetap kosong, hubungi admin.</p>
              </div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {plans.map((plan) => {
                  const selected = paymentPlanId === plan.id;
                  const saving = yearlySaving(plan);
                  return (
                    <Card
                      key={plan.id}
                      className={cn(
                        "h-full shadow-none transition-colors",
                        selected ? "border-[var(--pp-ink)] ring-2 ring-[var(--pp-ink)]/15" : "border-[var(--pp-line)]",
                      )}
                    >
                      <CardHeader>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <CardTitle className="text-lg">{plan.name}</CardTitle>
                            <CardDescription className="mt-1">{planTagline(plan)}</CardDescription>
                          </div>
                          {selected ? <Badge className="bg-[var(--pp-highlight)]">Dipilih</Badge> : null}
                        </div>
                      </CardHeader>
                      <CardContent className="flex flex-1 flex-col">
                        <div>
                          {Number(plan.discountMonthly) > 0 && plan.listMonthly ? (
                            <p className="text-sm text-[var(--pp-muted)] line-through">{formatRupiah(plan.listMonthly)}</p>
                          ) : null}
                          <p className="font-[family-name:var(--font-display)] text-3xl font-extrabold tracking-tight">
                            {formatRupiah(plan.priceMonthly)}
                          </p>
                          <p className="text-sm text-[var(--pp-muted)]">per bulan</p>
                          {plan.promo ? (
                            <p className="mt-2">
                              <Badge className="bg-[var(--pp-highlight)]">
                                {plan.promo.percent ? `Promo ${plan.promo.percent}%` : plan.promo.name}
                              </Badge>
                            </p>
                          ) : null}
                          {plan.renewalLocked ? (
                            <p className="mt-2 text-xs leading-relaxed text-[var(--pp-muted)]">
                              Harga perpanjangan Anda terkunci di harga ini.
                            </p>
                          ) : null}
                          {plan.priceYearly ? (
                            <p className="mt-2 text-xs leading-relaxed text-[var(--pp-muted)]">
                              atau {formatRupiah(plan.priceYearly)} per tahun
                              {saving ? `, hemat ${formatRupiah(saving)}` : ""}
                            </p>
                          ) : (
                            <p className="mt-2 text-xs text-[var(--pp-muted)]">Pembayaran tahunan belum tersedia.</p>
                          )}
                        </div>

                        <ul className="mt-5 space-y-2 text-sm">
                          {planHighlights(plan).map((highlight) => (
                            <li key={highlight} className="flex gap-2">
                              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pp-ink)]" aria-hidden="true" />
                              <span>{highlight}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="mt-auto pt-6">
                          <Button
                            type="button"
                            variant={selected ? "default" : "outline"}
                            className="w-full"
                            aria-pressed={selected}
                            onClick={() => selectPlan(plan.id)}
                          >
                            {selected ? "Paket dipilih" : `Pilih ${plan.name}`}
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>

          <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
            <Card id="form-pembayaran" className="scroll-mt-24">
              <CardHeader>
                <CardTitle>Kirim bukti pembayaran</CardTitle>
                <CardDescription>
                  Sudah transfer? Unggah bukti transfer di sini. Admin akan memeriksa bukti Anda, lalu paket aktif setelah disetujui.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {losesTrial ? (
                  <div role="note" className="rounded-lg border border-[var(--pp-terracotta)] bg-[var(--pp-blush)]/40 p-4">
                    <p className="font-semibold">Sisa masa trial tidak dibawa ke paket berbayar</p>
                    <p className="mt-1 text-sm leading-relaxed">
                      Masa aktif paket berbayar dimulai saat pembayaran disetujui, bukan diperpanjang dari akhir trial
                      {billing?.trialEndsAt ? ` (trial berakhir ${formatDate(billing.trialEndsAt)})` : ""}.
                      Hari trial yang tersisa hangus. Bayar saat Anda sudah siap memakai paket berbayar.
                    </p>
                  </div>
                ) : null}

                {pendingPayment ? (
                  <div className="rounded-lg border border-[var(--pp-line)] bg-[var(--pp-highlight)]/25 p-4">
                    <p className="font-semibold">Bukti pembayaran sedang diperiksa</p>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--pp-muted)]">
                      Admin akan memeriksa bukti yang sudah Anda kirim. Kirim bukti baru setelah ada keputusan.
                    </p>
                    {(() => {
                      const support = parseUserWhatsapp(supportWhatsapp);
                      return support.ok ? (
                        <a
                          href={`https://wa.me/${support.normalized}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-block text-sm font-semibold underline underline-offset-4"
                        >
                          Tanya admin lewat WhatsApp
                        </a>
                      ) : null;
                    })()}
                  </div>
                ) : null}

                <ol className="grid gap-2 sm:grid-cols-3">
                  {[
                    ["1. Transfer", "Bayar sesuai nominal di bawah."],
                    ["2. Unggah bukti", "Foto struk atau screenshot transfer."],
                    ["3. Tunggu", "Admin memeriksa, lalu paket aktif."],
                  ].map(([title, body]) => (
                    <li key={title} className="rounded-lg border border-[var(--pp-line)] bg-[var(--pp-paper)] p-3">
                      <p className="text-sm font-semibold">{title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--pp-muted)]">{body}</p>
                    </li>
                  ))}
                </ol>

                <div className="space-y-2">
                  <Label htmlFor="payment-plan">Paket yang dipilih</Label>
                  <select
                    id="payment-plan"
                    className="h-11 w-full rounded-md border border-[var(--pp-line)] bg-[var(--pp-white)] px-3 text-sm"
                    value={paymentPlanId}
                    onChange={(event) => setPaymentPlanId(event.target.value)}
                  >
                    <option value="">Pilih paket</option>
                    {plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.name} · {formatRupiah(plan.priceMonthly)} per bulan
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-[var(--pp-muted)]">Paket yang dipilih di atas akan aktif setelah pembayaran disetujui.</p>
                </div>

                <div className="space-y-2">
                  <Label>Lama langganan</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      variant={paymentCycle === "MONTHLY" ? "default" : "outline"}
                      className="w-full"
                      aria-pressed={paymentCycle === "MONTHLY"}
                      onClick={() => setPaymentCycle("MONTHLY")}
                    >
                      1 bulan
                    </Button>
                    <Button
                      type="button"
                      variant={paymentCycle === "YEARLY" ? "default" : "outline"}
                      className="w-full"
                      aria-pressed={paymentCycle === "YEARLY"}
                      onClick={() => setPaymentCycle("YEARLY")}
                    >
                      12 bulan
                    </Button>
                  </div>
                  <p className="text-xs text-[var(--pp-muted)]">
                    {selectedSaving
                      ? `Bayar setahun sekali lebih murah ${formatRupiah(selectedSaving)} dibanding bayar bulanan.`
                      : "Bayar setahun sekali untuk 12 bulan pemakaian."}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="payment-voucher">Kode voucher (opsional)</Label>
                  <div className="flex gap-2">
                    <Input
                      id="payment-voucher"
                      value={voucherCode}
                      onChange={(event) => setVoucherCode(event.target.value.toUpperCase())}
                      placeholder="Contoh: HEMAT20"
                      maxLength={64}
                      autoComplete="off"
                      aria-invalid={quoteError ? "true" : undefined}
                      aria-describedby="payment-voucher-help"
                    />
                    {quoteLoading ? <Loader2 className="mt-3 h-5 w-5 shrink-0 animate-spin text-[var(--pp-muted)]" aria-label="Menghitung harga" /> : null}
                  </div>
                  <p id="payment-voucher-help" className={cn("text-xs", quoteError ? "font-medium text-[var(--pp-danger)]" : "text-[var(--pp-muted)]")}>
                    {quoteError || "Voucher dan promo hanya berlaku untuk pembelian pertama. Perpanjangan memakai harga normal Anda."}
                  </p>
                </div>

                <div className="rounded-lg border border-[var(--pp-ink)] bg-[var(--pp-highlight)]/25 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--pp-muted)]">
                    Jumlah yang harus ditransfer
                  </p>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
                    <p className="font-[family-name:var(--font-display)] text-2xl font-extrabold tabular-nums" aria-live="polite">
                      {paymentAmount
                        ? formatRupiah(paymentAmount)
                        : paymentAmountMissing
                          ? "Harga tahunan belum tersedia"
                          : "Pilih paket dulu"}
                    </p>
                    {paymentAmount ? (
                      <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={() => void copyAmount()}>
                        <Copy className="mr-1.5 h-4 w-4" aria-hidden="true" />
                        Salin
                      </Button>
                    ) : null}
                  </div>
                  {paymentDiscount > 0 && paymentListPrice ? (
                    <div className="mt-2 space-y-1 text-xs text-[var(--pp-muted)]">
                      <p>Harga normal {formatRupiah(paymentListPrice)}</p>
                      <p className="font-medium text-[var(--pp-ink)]">
                        Diskon {formatRupiah(paymentDiscount)}
                        {activeQuote?.promo ? ` (${activeQuote.promo.code ?? activeQuote.promo.name})` : ""}
                      </p>
                    </div>
                  ) : null}
                  <p className="mt-2 text-xs leading-relaxed text-[var(--pp-muted)]">
                    {manualReady
                      ? "Transfer tepat sebesar ini ke rekening yang Anda pilih. Jangan ditambah atau dikurangi agar admin mudah mencocokkan."
                      : "Transfer manual sedang tidak tersedia. Gunakan cara bayar lain yang admin sediakan, atau hubungi admin."}
                  </p>
                  {paymentAmountMissing ? (
                    <p className="mt-2 text-xs font-medium text-[var(--pp-danger)]">
                      Paket ini belum punya harga tahunan. Pilih 1 bulan atau paket lain.
                    </p>
                  ) : null}
                </div>

                {manualReady ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--pp-muted)]">Rekening tujuan</p>
                    <BankAccountPicker
                      accounts={paymentInfo?.accounts ?? []}
                      value={paymentBankAccountId}
                      onChange={setPaymentBankAccountId}
                      name="billing-bank-account"
                    />
                    {paymentInfo?.note ? (
                      <p className="text-xs leading-relaxed text-[var(--pp-muted)]">{paymentInfo.note}</p>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-[var(--pp-line)] p-4">
                    <p className="text-sm font-semibold">
                      {paymentInfo?.ready ? "Transfer manual sedang ditutup" : "Rekening tujuan belum diatur"}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--pp-muted)]">
                      {paymentInfo?.ready
                        ? "Admin sedang menutup transfer manual. Gunakan cara bayar lain yang tampil, atau hubungi admin."
                        : "Hubungi admin untuk nomor rekening sebelum transfer."}
                    </p>
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="payment-whatsapp">Nomor WhatsApp (wajib, untuk konfirmasi pembayaran dan bantuan)</Label>
                  <Input
                    id="payment-whatsapp"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    value={paymentWhatsapp}
                    onChange={(event) => setPaymentWhatsapp(event.target.value)}
                    placeholder="0812-3456-7890 atau +62 812-3456-7890"
                    maxLength={40}
                    required
                    aria-invalid={whatsappTouched && !whatsappOk ? "true" : undefined}
                    aria-describedby={whatsappTouched && !whatsappOk ? "payment-whatsapp-error" : undefined}
                  />
                  {whatsappTouched && !whatsappOk ? (
                    <p id="payment-whatsapp-error" className="text-xs font-medium text-[var(--pp-danger)]">
                      {whatsapp.ok === false ? whatsapp.reason : "Nomor WhatsApp tidak valid."}
                    </p>
                  ) : (
                    <p id="payment-whatsapp-help" className="text-xs text-[var(--pp-muted)]">
                      Nomor WhatsApp Anda untuk dihubungi admin, bukan nomor perangkat gateway. Disimpan sebagai 62… dan hanya terlihat oleh Anda dan admin.
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="payment-reference">Nama pengirim atau kode referensi</Label>
                  <Input
                    id="payment-reference"
                    value={paymentReference}
                    onChange={(event) => setPaymentReference(event.target.value)}
                    placeholder="Contoh: Ayu Setiawan"
                    maxLength={120}
                    aria-describedby="payment-reference-help"
                  />
                  <p id="payment-reference-help" className="text-xs text-[var(--pp-muted)]">
                    Tulis nama yang muncul di mutasi bank, atau kode unik transfer. Ini membantu admin menemukan pembayaran Anda.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="payment-proof">Bukti transfer</Label>
                  <div className="relative">
                    <Input
                      key={proofInputKey}
                      id="payment-proof"
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="peer sr-only"
                      onChange={(event) => setPaymentProof(event.target.files?.[0] ?? null)}
                      aria-describedby="payment-proof-help"
                    />
                    <label
                      htmlFor="payment-proof"
                      className={cn(
                        "flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-center transition-colors",
                        "border-[var(--pp-line)] bg-[var(--pp-white)] hover:bg-[var(--pp-paper)]",
                        "peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring",
                        proofTooLarge ? "border-[var(--pp-danger)]" : "",
                      )}
                    >
                      <FileUp className="h-6 w-6 text-[var(--pp-ink)]" aria-hidden="true" />
                      <span className="max-w-full truncate text-sm font-semibold" title={paymentProof?.name}>
                        {paymentProof ? paymentProof.name : "Pilih foto atau PDF"}
                      </span>
                      <span className="text-xs text-[var(--pp-muted)]">
                        {paymentProof
                          ? `${formatBytes(paymentProof.size)}. Klik untuk mengganti.`
                          : "JPG, PNG, WebP, atau PDF. Maksimal 5 MB."}
                      </span>
                    </label>
                  </div>
                  <p id="payment-proof-help" className="text-xs text-[var(--pp-muted)]">
                    Unggah foto struk transfer, screenshot m-banking, atau PDF bukti transfer. Pastikan nominal dan tanggal terlihat jelas.
                  </p>
                  {proofTooLarge ? (
                    <p className="text-xs font-medium text-[var(--pp-danger)]">
                      File terlalu besar. Kecilkan sampai di bawah 5 MB, lalu pilih lagi.
                    </p>
                  ) : null}
                </div>

                <div className="rounded-lg border border-[var(--pp-line)] bg-[var(--pp-paper)] p-4">
                  <p className="text-sm font-semibold">Sebelum mengirim, pastikan:</p>
                  <ul className="mt-2 space-y-1.5">
                    {requirements.map((item) => (
                      <li key={item.label} className="flex items-start gap-2 text-sm">
                        {item.done ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pp-ink)]" aria-hidden="true" />
                        ) : (
                          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pp-muted)]" aria-hidden="true" />
                        )}
                        <span className={item.done ? "" : "text-[var(--pp-muted)]"}>{item.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button className="w-full" disabled={submitting || !formReady} onClick={() => void submitPayment()}>
                  {submitting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <FileUp className="mr-2 h-4 w-4" aria-hidden="true" />
                  )}
                  {submitting ? "Mengirim bukti..." : pendingPayment ? "Tunggu pemeriksaan admin" : "Kirim bukti pembayaran"}
                </Button>
                <p className="text-center text-xs leading-relaxed text-[var(--pp-muted)]">
                  Setelah terkirim, bukti tidak bisa diubah. Kalau ada kesalahan, tunggu keputusan admin lalu kirim ulang.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Riwayat pembayaran</CardTitle>
                <CardDescription>Semua bukti yang pernah Anda kirim, beserta keputusan admin.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {payments.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[var(--pp-line)] p-6 text-center">
                    <Clock3 className="mx-auto h-6 w-6 text-[var(--pp-muted)]" aria-hidden="true" />
                    <p className="mt-2 font-semibold">Belum ada pembayaran</p>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--pp-muted)]">
                      Setelah Anda mengirim bukti, statusnya muncul di sini.
                    </p>
                  </div>
                ) : (
                  payments.map((payment) => {
                    const info = paymentStatus(payment.status);
                    return (
                      <div key={payment.id} className="rounded-lg border border-[var(--pp-line)] p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-semibold">{payment.plan?.name ?? "Paket"}</p>
                            <p className="mt-0.5 text-sm text-[var(--pp-muted)]">
                              {formatRupiah(payment.amount)} · {cycleLabel(payment.billingCycle)}
                            </p>
                          </div>
                          <Badge className={info.tone}>{info.label}</Badge>
                        </div>
                        <p className="mt-2 text-xs text-[var(--pp-muted)]">
                          Dikirim {formatDateTime(payment.createdAt)}
                        </p>
                        {payment.reference ? (
                          <p className="mt-1 text-xs text-[var(--pp-muted)]">Referensi: {payment.reference}</p>
                        ) : null}
                        <p className="mt-2 text-sm">{info.note}</p>
                        {payment.proofUrl ? (
                          <a
                            className="mt-2 inline-block text-sm font-semibold underline underline-offset-4"
                            href={payment.proofUrl}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Lihat bukti transfer
                          </a>
                        ) : null}
                        {payment.reviewNote ? (
                          <div className="mt-2 rounded-md bg-[var(--pp-paper)] p-2 text-sm">
                            <span className="font-semibold">Catatan admin: </span>
                            {payment.reviewNote}
                          </div>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}

      <p className="flex items-center gap-2 text-xs text-[var(--pp-muted)]">
        <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        Pembayaran diverifikasi manual oleh admin. Harga paket sudah mencakup semua fitur yang tertera.
      </p>
    </div>
  );
}
