"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Gauge } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { buildUsageView, type UsageView } from "@/lib/usage-view";

/**
 * Indikator pemakaian ringkas di navbar (#76): persen pesan terpakai selalu
 * terlihat di sebelah jam, detailnya muncul saat diklik/diketuk.
 * Angka diambil dari /api/billing/summary, sumber yang sama dengan
 * halaman Tagihan, jadi tidak ada hitungan kedua yang bisa beda.
 * Paket tanpa batas (superadmin) menampilkan jumlah pesan terpakai,
 * bukan persen, karena persen dari tanpa batas tidak berarti.
 */
export function UsageIndicator() {
    const [view, setView] = useState<UsageView | null>(null);
    const [deviceCount, setDeviceCount] = useState<number | null>(null);

    useEffect(() => {
        let cancelled = false;
        fetch("/api/billing/summary")
            .then((res) => (res.ok ? res.json() : null))
            .then((body) => {
                if (cancelled || !body?.data) return;
                const data = body.data;
                setView(
                    buildUsageView({
                        status: data.status,
                        planCode: data.plan?.code ?? "",
                        trialEndsAt: data.trialEndsAt ?? null,
                        endsAt: data.endsAt ?? null,
                        entitlements: data.entitlements ?? [],
                        usage: data.usage ?? [],
                    }),
                );
                setDeviceCount(typeof data.deviceCount === "number" ? data.deviceCount : null);
            })
            .catch(() => {
                // Indikator ini pelengkap; gagal muat tidak boleh mengganggu navbar.
            });
        return () => {
            cancelled = true;
        };
    }, []);

    if (!view) return null;
    const unlimited = view.percent === null || view.messagesLimit === null;

    const toneClass =
        view.tone === "danger"
            ? "border-[var(--pp-danger)] bg-[var(--pp-danger)] text-white"
            : view.tone === "warning"
              ? "border-[var(--pp-ink)] bg-[var(--pp-highlight)] text-[var(--pp-ink)]"
              : "border-[var(--pp-line)] bg-[var(--pp-white)] text-foreground";

    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    aria-label={unlimited ? `Pesan terpakai ${view.messagesUsed}. Lihat detail pemakaian` : `Pemakaian pesan ${view.percent} persen. Lihat detail pemakaian`}
                    className={`flex min-h-11 items-center gap-1.5 rounded-md border px-2.5 text-xs font-bold transition-colors hover:bg-[var(--pp-mint)] ${toneClass}`}
                >
                    <Gauge size={15} aria-hidden="true" />
                    <span>{unlimited ? `${view.messagesUsed.toLocaleString("id-ID")} pesan` : `${view.percent}%`}</span>
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="end"
                className="w-72 rounded-xl border border-[var(--pp-ink)] bg-[var(--pp-paper)] p-4 shadow-[0_1px_3px_rgba(26,51,0,0.12)]"
            >
                <p className="text-sm font-bold">
                    {view.isTrial ? "Masa coba" : "Pemakaian paket"}
                </p>
                <dl className="mt-3 space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">Pesan</dt>
                        <dd className="font-semibold">
                            {unlimited
                                ? `${view.messagesUsed.toLocaleString("id-ID")} (tanpa batas)`
                                : `${view.messagesUsed.toLocaleString("id-ID")} dari ${view.messagesLimit?.toLocaleString("id-ID")} (${view.percent}%)`}
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">Perangkat</dt>
                        <dd className="font-semibold">
                            {deviceCount ?? 0}
                            {view.devicesLimit !== null ? ` dari ${view.devicesLimit}` : ""}
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">Broadcast</dt>
                        <dd className="font-semibold">
                            {view.broadcastsUsed.toLocaleString("id-ID")}
                            {view.broadcastsLimit !== null
                                ? ` dari ${view.broadcastsLimit.toLocaleString("id-ID")}`
                                : ""}
                        </dd>
                    </div>
                    {view.daysLeft !== null && (
                        <div className="flex items-center justify-between gap-3">
                            <dt className="text-muted-foreground">Sisa waktu</dt>
                            <dd className="font-semibold">{view.daysLeft} hari</dd>
                        </div>
                    )}
                </dl>
                {!unlimited && (
                <div
                    className="mt-3 h-2 overflow-hidden rounded-full border border-[var(--pp-line)] bg-[var(--pp-white)]"
                    role="progressbar"
                    aria-valuenow={view.percent ?? 0}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="Persentase pesan terpakai"
                >
                    <div
                        className={`h-full ${view.tone === "danger" ? "bg-[var(--pp-danger)]" : view.tone === "warning" ? "bg-[var(--pp-highlight)]" : "bg-[var(--pp-mint)]"}`}
                        style={{ width: `${view.percent}%` }}
                    />
                </div>
                )}
                {!unlimited && view.tone !== "normal" && (
                    <p
                        role="alert"
                        className={`mt-3 rounded-md border px-3 py-2 text-sm font-semibold ${
                            view.tone === "danger"
                                ? "border-[var(--pp-danger)] bg-[var(--pp-danger)] text-white"
                                : "border-[var(--pp-ink)] bg-[var(--pp-highlight)] text-[var(--pp-ink)]"
                        }`}
                    >
                        Kuota pesan hampir habis. Sisa{" "}
                        {Math.max(0, (view.messagesLimit ?? 0) - view.messagesUsed).toLocaleString("id-ID")}{" "}
                        pesan. Perpanjang atau naikkan paket di Tagihan supaya pengiriman tidak
                        berhenti.
                    </p>
                )}
                <Link
                    href="/dashboard/billing"
                    className="mt-4 flex min-h-11 items-center justify-center rounded-md border border-[var(--pp-ink)] bg-[var(--pp-ink)] px-3 text-sm font-bold text-white transition-colors hover:opacity-90"
                >
                    Buka Tagihan
                </Link>
            </PopoverContent>
        </Popover>
    );
}
