"use client";

import { useCallback, useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

type Settings = {
  silentEnabled: boolean;
  silentDelayHours: number;
  silentMessage: string | null;
  silentSecondEnabled: boolean;
  silentSecondDelayDays: number;
  silentSecondMessage: string | null;
  orderEnabled: boolean;
  orderReminderMinutesBefore: number;
  orderMessage: string | null;
};

type Job = {
  id: string;
  trigger: "SILENT_CUSTOMER" | "CATALOG_ORDER";
  step: number;
  recipientJid: string;
  status: "PENDING" | "PROCESSING" | "SENT" | "CANCELLED" | "SKIPPED" | "FAILED";
  reasonCode: string | null;
  dueAt: string;
  sentAt: string | null;
  createdAt: string;
};

const STATUS_LABEL: Record<Job["status"], string> = {
  PENDING: "Menunggu waktu kirim",
  PROCESSING: "Sedang diproses",
  SENT: "Terkirim",
  CANCELLED: "Batal",
  SKIPPED: "Dilewati",
  FAILED: "Gagal",
};

const REASON_LABEL: Record<string, string> = {
  CUSTOMER_REPLIED: "pelanggan sudah membalas",
  OWNER_REPLIED: "sudah kamu balas sendiri",
  ORDER_SETTLED: "order sudah dibayar atau batal",
  ORDER_EXPIRED: "batas tahan stok sudah lewat",
  OPTED_OUT: "nomor berhenti berlangganan",
  QUOTA_EXCEEDED: "kuota pesan habis",
  SESSION_DISCONNECTED: "perangkat WhatsApp tidak tersambung",
  SESSION_MISSING: "perangkat WhatsApp tidak ditemukan",
  SELF_CHAT: "nomor sendiri dilewati",
  RECIPIENT_NOT_PRIVATE: "bukan chat pribadi",
  ORDER_MISSING: "order tidak ditemukan",
  MESSAGE_EMPTY: "isi pesan masih kosong",
  TENANT_MISSING: "akun tidak ditemukan",
  RETRY: "dicoba ulang",
  SEND_FAILED: "gagal dikirim",
  SETTINGS_DISABLED: "fitur dimatikan",
};

async function api(path: string, init?: RequestInit) {
  const response = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.error?.message ?? body?.error ?? body?.message ?? "Permintaan gagal");
  }
  return body.data;
}

export default function FollowUpPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);

  const load = useCallback(async () => {
    try {
      const [loadedSettings, loadedJobs] = await Promise.all([
        api("/api/followup/settings"),
        api("/api/followup/jobs"),
      ]);
      setSettings(loadedSettings);
      setJobs(loadedJobs);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal memuat pengaturan follow-up");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!settings) return;
    setSaving(true);
    try {
      const saved = await api("/api/followup/settings", {
        method: "PUT",
        body: JSON.stringify(settings),
      });
      setSettings(saved);
      toast.success("Pengaturan follow-up tersimpan");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  }

  if (loading || !settings) {
    return (
      <div className="flex items-center gap-2 p-6 text-sm">
        <LoaderCircle className="h-4 w-4 animate-spin" /> Memuat follow-up…
      </div>
    );
  }

  const patch = (partial: Partial<Settings>) => setSettings({ ...settings, ...partial });

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Follow-up</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Pesan lanjutan yang terkirim sendiri, pakai kata-katamu sendiri. Bawaannya mati,
          nyalakan hanya yang kamu mau. Follow-up berhenti sendiri kalau pelanggan membalas,
          dan kuota pesanmu kepotong seperti pesan biasa.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-4">
            Pelanggan diam sesudah tanya-tanya
            <Switch
              checked={settings.silentEnabled}
              onCheckedChange={(checked) => patch({ silentEnabled: checked })}
              aria-label="Nyalakan follow-up pelanggan diam"
            />
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Kalau pelanggan chat lalu diam, PesanPro mengirim pesan ini sekali.
            Tulis {"{nama}"} untuk nama pelanggan.
          </p>
          <div className="max-w-xs space-y-2">
            <Label htmlFor="silentDelay">Kirim sesudah diam selama (jam)</Label>
            <Input
              id="silentDelay"
              type="number"
              min={1}
              max={168}
              value={settings.silentDelayHours}
              onChange={(event) => patch({ silentDelayHours: Number(event.target.value) })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="silentMessage">Isi pesan</Label>
            <Textarea
              id="silentMessage"
              rows={3}
              value={settings.silentMessage ?? ""}
              onChange={(event) => patch({ silentMessage: event.target.value })}
            />
          </div>
          <div className="flex items-center justify-between gap-4 border-t pt-4">
            <div>
              <p className="text-sm font-medium">Pesan kedua kalau tetap diam</p>
              <p className="text-sm text-muted-foreground">Dikirim sekali lagi, lalu berhenti.</p>
            </div>
            <Switch
              checked={settings.silentSecondEnabled}
              disabled={!settings.silentEnabled}
              onCheckedChange={(checked) => patch({ silentSecondEnabled: checked })}
              aria-label="Nyalakan follow-up kedua"
            />
          </div>
          {settings.silentSecondEnabled ? (
            <>
              <div className="max-w-xs space-y-2">
                <Label htmlFor="silentSecondDelay">Kirim pesan kedua sesudah (hari)</Label>
                <Input
                  id="silentSecondDelay"
                  type="number"
                  min={1}
                  max={30}
                  value={settings.silentSecondDelayDays}
                  onChange={(event) => patch({ silentSecondDelayDays: Number(event.target.value) })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="silentSecondMessage">Isi pesan kedua</Label>
                <Textarea
                  id="silentSecondMessage"
                  rows={3}
                  value={settings.silentSecondMessage ?? ""}
                  onChange={(event) => patch({ silentSecondMessage: event.target.value })}
                />
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-4">
            Order katalog belum dibayar
            <Switch
              checked={settings.orderEnabled}
              onCheckedChange={(checked) => patch({ orderEnabled: checked })}
              aria-label="Nyalakan pengingat order katalog"
            />
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Pelanggan yang pesan dari katalog tapi belum transfer diingatkan sebelum
            batas tahan stok 3 jam habis. Tulis {"{nama}"}, {"{produk}"}, {"{kode}"},
            dan {"{total}"} untuk rincian ordernya. Hanya pelanggan yang mengisi nomor
            WhatsApp saat order yang bisa diingatkan.
          </p>
          <div className="max-w-xs space-y-2">
            <Label htmlFor="orderReminder">Ingatkan berapa menit sebelum batas habis</Label>
            <Input
              id="orderReminder"
              type="number"
              min={5}
              max={170}
              value={settings.orderReminderMinutesBefore}
              onChange={(event) => patch({ orderReminderMinutesBefore: Number(event.target.value) })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="orderMessage">Isi pesan pengingat</Label>
            <Textarea
              id="orderMessage"
              rows={3}
              value={settings.orderMessage ?? ""}
              onChange={(event) => patch({ orderMessage: event.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      <Button onClick={save} disabled={saving} className="min-h-11">
        {saving ? "Menyimpan…" : "Simpan pengaturan"}
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>Follow-up terakhir</CardTitle>
        </CardHeader>
        <CardContent>
          {jobs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Belum ada follow-up. Sesudah dinyalakan, yang terkirim atau batal akan tampil di sini.
            </p>
          ) : (
            <ul className="divide-y">
              {jobs.map((job) => (
                <li key={job.id} className="flex flex-wrap items-center gap-2 py-3 text-sm">
                  <Badge variant="outline">
                    {job.trigger === "SILENT_CUSTOMER" ? `Pelanggan diam${job.step === 2 ? " (kedua)" : ""}` : "Order katalog"}
                  </Badge>
                  <span>{job.recipientJid.replace("@s.whatsapp.net", "")}</span>
                  <span className="text-muted-foreground">
                    {STATUS_LABEL[job.status]}
                    {job.reasonCode && REASON_LABEL[job.reasonCode] ? ` — ${REASON_LABEL[job.reasonCode]}` : ""}
                  </span>
                  <span className="ml-auto text-muted-foreground">
                    {new Date(job.sentAt ?? job.dueAt).toLocaleString("id-ID")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
