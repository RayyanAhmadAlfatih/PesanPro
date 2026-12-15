/**
 * Single source of truth for subscription status labels. The Tagihan page and
 * the dashboard Ringkasan must always answer "what is my plan status?" with
 * the same words, so both read this mapping from the same billing snapshot.
 */
export type BillingStatusView = {
  label: string;
  note: string;
  tone: string;
  surface: string;
};

export type BillingStatusInput = {
  status: string;
  plan: { code: string; name: string };
  /** Trial ditolak karena nomor WhatsApp-nya sudah pernah dipakai. */
  trialDenied?: boolean;
} | null;

export function subscriptionStatusView(billing: BillingStatusInput): BillingStatusView {
  if (!billing) {
    return {
      label: "Belum ada data",
      note: "Akun Anda belum punya paket. Pilih paket di bawah untuk mulai.",
      tone: "bg-[var(--pp-white)] text-[var(--pp-ink)]",
      surface: "border-[var(--pp-line)] bg-[var(--pp-paper)]",
    };
  }
  if (billing.trialDenied) {
    return {
      label: "Trial ditolak",
      note: "Nomor WhatsApp yang dipasang sudah pernah memakai trial. Pilih paket untuk memakai akun ini.",
      tone: "border-[var(--pp-danger)] bg-[var(--pp-danger)] text-white",
      surface: "border-[var(--pp-danger)] bg-[var(--pp-paper)]",
    };
  }
  if (billing.plan.code === "TRIAL" && billing.status === "TRIAL") {
    return {
      label: "Masa coba",
      note: "Fitur inti aktif sampai masa coba berakhir. Data tetap tersimpan setelah itu.",
      tone: "bg-[var(--pp-white)] text-[var(--pp-ink)]",
      surface: "border-[var(--pp-ink)] bg-[var(--pp-mint)]",
    };
  }
  if (billing.plan.code === "TRIAL" && billing.status === "EXPIRED") {
    return {
      label: "Masa coba berakhir",
      note: "Masa coba sudah selesai dan akun terkunci. Data tetap ada; pilih paket untuk aktif lagi.",
      tone: "border-[var(--pp-danger)] bg-[var(--pp-danger)] text-white",
      surface: "border-[var(--pp-danger)] bg-[var(--pp-paper)]",
    };
  }
  if (billing.plan.code === "PENDING") {
    return {
      label: "Belum aktif",
      note: "Pilih paket di bawah, transfer, lalu unggah bukti. Setelah disetujui, semua fitur aktif.",
      tone: "bg-[var(--pp-white)] text-[var(--pp-ink)]",
      surface: "border-[var(--pp-ink)] bg-[var(--pp-highlight)]/25",
    };
  }
  if (billing.status === "GRACE_PERIOD") {
    return {
      label: "Masa tenggang",
      note: "Paket sudah lewat jatuh tempo. Segera perpanjang agar pengiriman tidak berhenti.",
      tone: "border-[var(--pp-terracotta)] bg-[var(--pp-terracotta)] text-white",
      surface: "border-[var(--pp-terracotta)] bg-[var(--pp-paper)]",
    };
  }
  if (billing.status === "EXPIRED") {
    return {
      label: "Kedaluwarsa",
      note: "Paket sudah berakhir. Pilih paket untuk mengaktifkan lagi.",
      tone: "border-[var(--pp-danger)] bg-[var(--pp-danger)] text-white",
      surface: "border-[var(--pp-danger)] bg-[var(--pp-paper)]",
    };
  }
  if (billing.status === "SUSPENDED") {
    return {
      label: "Ditangguhkan",
      note: "Hubungi admin untuk informasi lebih lanjut.",
      tone: "bg-[var(--pp-white)] text-[var(--pp-ink)]",
      surface: "border-[var(--pp-ink)] bg-[var(--pp-blush)]/40",
    };
  }
  if (billing.status === "CANCELLED") {
    return {
      label: "Dibatalkan",
      note: "Paket sudah dibatalkan. Pilih paket untuk memulai lagi.",
      tone: "bg-[var(--pp-white)] text-[var(--pp-ink)]",
      surface: "border-[var(--pp-ink)] bg-[var(--pp-blush)]/40",
    };
  }
  return {
    label: "Aktif",
    note: "Paket Anda aktif dan bisa dipakai.",
    tone: "bg-[var(--pp-white)] text-[var(--pp-ink)]",
    surface: "border-[var(--pp-ink)] bg-[var(--pp-mint)]",
  };
}

/**
 * Temuan audit 13 Des 2026 (#80): pembayaran pertama di tengah trial memulai
 * masa aktif baru, bukan melanjutkan sisa trial. Tagihan memakai predikat ini
 * untuk menampilkan peringatan sebelum bukti bayar dikirim, supaya keputusan
 * membayar lebih awal tidak mengejutkan.
 */
export function losesRemainingTrialOnFirstPayment(billing: BillingStatusInput) {
  if (!billing || billing.trialDenied) return false;
  return billing.plan.code === "TRIAL" && billing.status === "TRIAL";
}
