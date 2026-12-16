"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Check,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Megaphone,
  MessageSquareReply,
  MessagesSquare,
  RefreshCw,
  Send,
  Smartphone,
  Trophy,
  Users,
  Wallet,
  Webhook,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorScreen, LoadingScreen } from "@/components/dashboard/superadmin/shared";
import { formatRupiah } from "@/lib/promo-pricing";
import { anonymizeLeaderboard, formatCount, type ShowcaseStats } from "@/lib/showcase";

type ShowcaseData = ShowcaseStats & { caption: string; generatedAt: string };

function BigStat({
  label,
  value,
  note,
  icon,
}: {
  label: string;
  value: string;
  note?: string;
  icon: React.ReactNode;
}) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--pp-muted)]">{label}</p>
          <span className="text-[var(--pp-muted)]">{icon}</span>
        </div>
        <p className="mt-2 font-[family-name:var(--font-display)] text-4xl font-extrabold tabular-nums">
          {value}
        </p>
        {note ? <p className="mt-1 text-sm text-[var(--pp-muted)]">{note}</p> : null}
      </CardContent>
    </Card>
  );
}

export default function SuperadminPamerPage() {
  const [data, setData] = useState<ShowcaseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [hideNames, setHideNames] = useState(true);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const response = await fetch("/api/admin/showcase");
      if (!response.ok) throw new Error("showcase failed");
      const body = (await response.json()) as { data: ShowcaseData };
      setData(body.data);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const copyCaption = useCallback(async () => {
    if (!data) return;
    try {
      await navigator.clipboard.writeText(data.caption);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }, [data]);

  if (loading && !data) return <LoadingScreen label="Memuat angka Pamer" />;
  if (!data || failed) return <ErrorScreen onRetry={() => void load()} />;

  const leaderboard = anonymizeLeaderboard(data.leaderboard, hideNames);
  const maxSent = Math.max(1, ...leaderboard.map((entry) => entry.messagesSent));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--pp-muted)]">
            SuperAdmin
          </p>
          <h1 className="text-3xl font-bold tracking-tight">Pamer</h1>
          <p className="text-sm text-[var(--pp-muted)]">
            Angka nyata PesanPro buat screenshot medsos. Nama tenant disembunyikan secara bawaan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            className="min-h-11"
            aria-pressed={hideNames}
            onClick={() => setHideNames((value) => !value)}
          >
            {hideNames ? <EyeOff className="mr-2 h-4 w-4" /> : <Eye className="mr-2 h-4 w-4" />}
            {hideNames ? "Nama disembunyikan" : "Nama ditampilkan"}
          </Button>
          <Button variant="outline" className="min-h-11" onClick={() => void load()} disabled={loading}>
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="mr-2 h-4 w-4" />
            )}
            Muat ulang
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <BigStat
          label="Pemasukan disetujui"
          value={formatRupiah(data.revenueTotal)}
          note={`${formatCount(data.paymentCount)} pembayaran · bulan ini ${formatRupiah(data.revenueThisMonth)}`}
          icon={<Wallet className="h-5 w-5" />}
        />
        <BigStat
          label="Total pengguna"
          value={formatCount(data.totalUsers)}
          note={`${formatCount(data.paidUsers)} berbayar aktif · ${formatCount(data.trialUsers)} masa coba`}
          icon={<Users className="h-5 w-5" />}
        />
        <BigStat
          label="Perangkat tersambung"
          value={`${formatCount(data.devicesConnected)} / ${formatCount(data.devicesTotal)}`}
          note="Nomor WhatsApp yang lagi online"
          icon={<Smartphone className="h-5 w-5" />}
        />
        <BigStat
          label="Pesan terkirim"
          value={formatCount(data.messagesSent)}
          icon={<Send className="h-5 w-5" />}
        />
        <BigStat
          label="Pesan masuk"
          value={formatCount(data.messagesReceived)}
          icon={<MessagesSquare className="h-5 w-5" />}
        />
        <BigStat
          label="Broadcast selesai"
          value={formatCount(data.broadcastsCompleted)}
          icon={<Megaphone className="h-5 w-5" />}
        />
        <BigStat
          label="Balasan otomatis terpicu"
          value={formatCount(data.autoRepliesTriggered)}
          icon={<Bot className="h-5 w-5" />}
        />
        <BigStat
          label="Webhook terkirim sukses"
          value={formatCount(data.webhooksDelivered)}
          icon={<Webhook className="h-5 w-5" />}
        />
        <BigStat
          label="Pembayaran bulan ini"
          value={formatRupiah(data.revenueThisMonth)}
          note="Dari pembayaran yang sudah disetujui"
          icon={<MessageSquareReply className="h-5 w-5" />}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="h-5 w-5" />
              Leaderboard pesan terkirim
            </CardTitle>
            <CardDescription>
              {hideNames
                ? "Nama disembunyikan, aman buat screenshot."
                : "Nama asli tenant. Hati-hati sebelum screenshot."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {leaderboard.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[var(--pp-line)] p-4 text-center text-sm text-[var(--pp-muted)]">
                Belum ada pesan terkirim.
              </p>
            ) : (
              <ol className="space-y-3">
                {leaderboard.map((entry, index) => (
                  <li key={`${entry.name}-${index}`} className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="font-semibold">
                        {index + 1}. {entry.name}
                      </span>
                      <span className="tabular-nums">{formatCount(entry.messagesSent)} pesan</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[var(--pp-paper)]">
                      <div
                        className="h-full bg-[var(--pp-ink)]"
                        style={{ width: `${Math.max(4, (entry.messagesSent / maxSent) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Caption siap salin</CardTitle>
            <CardDescription>Tanpa nama tenant, aman ditempel ke medsos.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <pre className="whitespace-pre-wrap rounded-lg border border-[var(--pp-line)] bg-[var(--pp-paper)] p-4 text-sm">
              {data.caption}
            </pre>
            <Button className="min-h-11" onClick={() => void copyCaption()}>
              {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
              {copied ? "Caption tersalin" : "Salin caption"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
