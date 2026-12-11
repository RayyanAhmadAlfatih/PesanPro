"use client";

import { useEffect, useState } from "react";
import { FlaskConical, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ErrorScreen, LoadingScreen } from "@/components/dashboard/superadmin/shared";

interface Entitlement {
  feature: string;
  enabled: boolean;
  limitValue: string | null;
}

interface AdminPlan {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  trialDays: number;
  priceMonthly: string | null;
  priceYearly: string | null;
  entitlements: Entitlement[];
}

// Limit trial yang bisa diatur angkanya. BROADCAST_MIN_DELAY_MS tersimpan dalam
// milidetik dan ditampilkan dalam detik.
const NUMERIC_LIMITS: Array<{ feature: string; label: string; unitMs?: boolean }> = [
  { feature: "MESSAGES_MONTHLY", label: "Pesan per bulan" },
  { feature: "DEVICES", label: "Nomor WhatsApp" },
  { feature: "AUTOREPLY_RULES", label: "Aturan balasan otomatis" },
  { feature: "BROADCASTS_MONTHLY", label: "Broadcast per bulan" },
  { feature: "BROADCAST_RECIPIENTS_PER_BATCH", label: "Penerima per broadcast" },
  { feature: "BROADCAST_MIN_DELAY_MS", label: "Jeda antar pesan", unitMs: true },
  { feature: "SCHEDULED_MESSAGES", label: "Pesan terjadwal" },
  { feature: "WEBHOOKS", label: "Webhook" },
  { feature: "API_REQUESTS_PER_MINUTE", label: "Permintaan API per menit" },
  { feature: "API_REQUESTS_MONTHLY", label: "Permintaan API per bulan" },
];

const SWITCH_LIMITS = [
  { feature: "API_ACCESS", label: "Akses API" },
  { feature: "API_KEYS", label: "Kunci API" },
] as const;

type LimitState = Record<string, { enabled: boolean; limit: string }>;

function toDisplaySeconds(limitValue: string | null) {
  const ms = Number(limitValue);
  if (!Number.isFinite(ms) || ms <= 0) return "";
  return String(Math.round(ms / 1000));
}

function fromDisplaySeconds(value: string) {
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return String(Math.round(seconds * 1000));
}

export default function SuperadminTrialPage() {
  const [plan, setPlan] = useState<AdminPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [active, setActive] = useState(false);
  const [trialDays, setTrialDays] = useState("14");
  const [limits, setLimits] = useState<LimitState>({});
  const [busy, setBusy] = useState(false);

  const loadPlan = async () => {
    setLoadError(null);
    try {
      const response = await fetch("/api/admin/plans", { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Daftar paket gagal dimuat.");
      const trial = (body.data as AdminPlan[]).find((item) => item.code === "TRIAL") ?? null;
      setPlan(trial);
      if (trial) {
        setActive(trial.isActive);
        setTrialDays(String(trial.trialDays ?? 0));
        setLimits((current) => {
          const next: LimitState = { ...current };
          for (const item of NUMERIC_LIMITS) {
            const found = trial.entitlements.find((e) => e.feature === item.feature);
            next[item.feature] = {
              enabled: found?.enabled ?? false,
              limit: item.unitMs ? toDisplaySeconds(found?.limitValue ?? null) : found?.limitValue ?? "",
            };
          }
          for (const item of SWITCH_LIMITS) {
            const found = trial.entitlements.find((e) => e.feature === item.feature);
            next[item.feature] = { enabled: found?.enabled ?? false, limit: "" };
          }
          return next;
        });
      }
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Daftar paket gagal dimuat.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPlan();
  }, []);

  const saveTrial = async () => {
    if (!plan) return;
    const days = Number(trialDays);
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      toast.error("Lama trial harus angka 0 sampai 365 hari.");
      return;
    }
    for (const item of NUMERIC_LIMITS) {
      const raw = limits[item.feature]?.limit ?? "";
      if (raw !== "" && (!Number.isInteger(Number(raw)) || Number(raw) < 0)) {
        toast.error(`${item.label} harus angka bulat 0 atau lebih.`);
        return;
      }
    }
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/plans/${plan.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          isActive: active,
          trialDays: days,
          entitlements: [
            ...SWITCH_LIMITS.map((item) => ({ feature: item.feature, enabled: limits[item.feature]?.enabled ?? false, limit: null })),
            ...NUMERIC_LIMITS.map((item) => {
              const raw = limits[item.feature]?.limit ?? "";
              const limit = raw === "" ? null : item.unitMs ? fromDisplaySeconds(raw) : raw;
              return { feature: item.feature, enabled: limit !== null, limit };
            }),
          ],
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Pengaturan trial gagal disimpan.");
      toast.success("Pengaturan trial tersimpan. Akun berikutnya memakai angka baru.");
      await loadPlan();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Pengaturan trial gagal disimpan.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingScreen />;
  if (loadError) return <ErrorScreen onRetry={() => void loadPlan()} />;

  if (!plan) {
    return (
      <div className="space-y-6">
        <TrialHeader />
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><FlaskConical className="h-5 w-5" />Paket TRIAL belum ada</CardTitle>
            <CardDescription>
              Akun baru butuh paket berkode TRIAL untuk mendapat masa coba. Tanpa paket itu, akun baru duduk
              di paket default tanpa akses sampai pembayaran disetujui.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <TrialHeader />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><FlaskConical className="h-5 w-5" />Masa coba akun baru</CardTitle>
          <CardDescription>
            Saklar menghidupkan atau mematikan trial. Mematikannya membuat akun baru duduk di paket default
            tanpa akses sampai pembayaran disetujui; akun yang sedang trial tidak terpengaruh.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-center justify-between gap-4 rounded-lg border border-[var(--pp-line)] p-4">
            <div>
              <p className="font-semibold">Trial aktif</p>
              <p className="text-sm text-[var(--pp-muted)]">Akun baru langsung mendapat masa coba saat mendaftar.</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={active ? "outline" : "secondary"}>{active ? "AKTIF" : "MATI"}</Badge>
              <Switch checked={active} onCheckedChange={setActive} aria-label="Aktifkan trial" />
            </div>
          </div>

          <div className="max-w-xs space-y-2">
            <Label htmlFor="trial-days">Lama trial (hari)</Label>
            <Input
              id="trial-days"
              inputMode="numeric"
              value={trialDays}
              onChange={(event) => setTrialDays(event.target.value.replace(/\D/g, ""))}
              aria-describedby="trial-days-hint"
            />
            <p id="trial-days-hint" className="text-xs text-[var(--pp-muted)]">
              Dihitung sejak akun dibuat. Angka 0 menonaktifkan trial walau saklarnya aktif.
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Batas masa coba</CardTitle>
          <CardDescription>
            Berlaku untuk semua akun yang sedang dan akan trial. Kosongkan untuk menutup fitur itu.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {NUMERIC_LIMITS.map((item) => (
              <div key={item.feature} className="space-y-2">
                <Label htmlFor={`limit-${item.feature}`}>{item.label}{item.unitMs ? " (detik)" : ""}</Label>
                <Input
                  id={`limit-${item.feature}`}
                  inputMode="numeric"
                  value={limits[item.feature]?.limit ?? ""}
                  onChange={(event) => setLimits((current) => ({
                    ...current,
                    [item.feature]: { ...current[item.feature], limit: event.target.value.replace(/\D/g, "") },
                  }))}
                  placeholder={item.unitMs ? "5" : "0"}
                />
              </div>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {SWITCH_LIMITS.map((item) => (
              <div key={item.feature} className="flex items-center justify-between gap-4 rounded-lg border border-[var(--pp-line)] p-4">
                <Label htmlFor={`switch-${item.feature}`} className="font-semibold">{item.label}</Label>
                <Switch
                  id={`switch-${item.feature}`}
                  checked={limits[item.feature]?.enabled ?? false}
                  onCheckedChange={(checked) => setLimits((current) => ({
                    ...current,
                    [item.feature]: { ...current[item.feature], enabled: checked },
                  }))}
                />
              </div>
            ))}
          </div>

          <Button className="min-h-11" disabled={busy} onClick={() => void saveTrial()}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Simpan pengaturan trial
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function TrialHeader() {
  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--pp-muted)]">SuperAdmin</p>
      <h1 className="text-3xl font-bold tracking-tight">Trial</h1>
      <p className="text-sm text-[var(--pp-muted)]">
        Saklar trial, lama masa coba, dan batas fiturnya. Perubahan berlaku untuk akun berikutnya.
      </p>
    </div>
  );
}
