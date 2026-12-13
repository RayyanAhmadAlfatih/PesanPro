'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { parseUserWhatsapp } from '@/lib/whatsapp-number';

interface PlanEntitlement {
  feature: string;
  enabled: boolean;
  limitValue: string | null;
}

interface Plan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  priceMonthly: string | null;
  priceYearly: string | null;
  currency: string;
  entitlements: PlanEntitlement[];
}

interface OnboardingPayload {
  registrationEnabled: boolean;
  supportWhatsapp: string;
  plans: Plan[];
}

const STEPS = ['Paket', 'Email', 'Kata sandi'] as const;

function formatRupiah(value: string | number | null | undefined) {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return 'Belum tersedia';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatNumber(value: string | null) {
  const amount = Number(value ?? 0);
  if (!Number.isFinite(amount)) return '0';
  return new Intl.NumberFormat('id-ID').format(amount);
}

function planFacts(plan: Plan) {
  const get = (feature: string) => plan.entitlements.find((item) => item.feature === feature && item.enabled);
  const facts: string[] = [];
  const devices = get('DEVICES');
  if (devices?.limitValue) facts.push(`${formatNumber(devices.limitValue)} nomor WhatsApp`);
  const messages = get('MESSAGES_MONTHLY');
  if (messages?.limitValue) facts.push(`${formatNumber(messages.limitValue)} pesan per bulan`);
  return facts;
}

function passwordIssue(password: string) {
  if (password.length < 10) return 'Kata sandi minimal 10 karakter.';
  if (!/[a-z]/.test(password)) return 'Kata sandi harus punya huruf kecil.';
  if (!/[A-Z]/.test(password)) return 'Kata sandi harus punya huruf besar.';
  if (!/[0-9]/.test(password)) return 'Kata sandi harus punya angka.';
  return null;
}

function ErrorNotice({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <div
      id={id}
      role="alert"
      aria-live="assertive"
      className="rounded-md border border-[var(--pp-danger)] bg-[var(--pp-white)] px-3 py-2 text-sm font-medium text-[var(--pp-danger)]"
    >
      {message}
    </div>
  );
}

export default function RegisterPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [data, setData] = useState<OnboardingPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [planId, setPlanId] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [otpSent, setOtpSent] = useState(false);
  const [payNow, setPayNow] = useState(false);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailTaken, setEmailTaken] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const cooldownUntil = useRef<number>(0);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/public/onboarding', { cache: 'no-store' })
      .then(async (response) => {
        const body = await response.json().catch(() => null);
        if (!response.ok || !body?.data) throw new Error('Data pendaftaran tidak bisa dimuat.');
        if (cancelled) return;
        const payload = body.data as OnboardingPayload;
        setData(payload);
        setPlanId((current) => current || payload.plans[0]?.id || '');
      })
      .catch((cause: unknown) => {
        if (!cancelled) setLoadError(cause instanceof Error ? cause.message : 'Data pendaftaran tidak bisa dimuat.');
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((cooldownUntil.current - Date.now()) / 1000));
      setResendIn(remaining);
      if (remaining === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendIn]);

  const plans = useMemo(() => data?.plans ?? [], [data]);
  const selectedPlan = useMemo(() => plans.find((plan) => plan.id === planId) ?? null, [plans, planId]);

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const codeOk = /^\d{6}$/.test(code);
  // Nomor WhatsApp wajib (keputusan pemilik 13 Des 2026): ini gateway WhatsApp,
  // admin perlu kontak aktif untuk setiap tenant sejak awal.
  const whatsappParsed = parseUserWhatsapp(whatsapp);
  const whatsappOk = whatsappParsed.ok;
  const whatsappTouched = whatsapp.length > 0;
  const passwordProblem = passwordIssue(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const accountReady =
    name.trim().length >= 2 && emailValid && codeOk && whatsappOk && passwordProblem === null && passwordsMatch;

  const startCooldown = (seconds: number) => {
    cooldownUntil.current = Date.now() + seconds * 1000;
    setResendIn(seconds);
  };

  const sendCode = async () => {
    setError(null);
    setEmailTaken(false);
    setSending(true);
    try {
      const response = await fetch('/api/auth/register/otp', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const body = await response.json().catch(() => null);
      if (response.ok) {
        setOtpSent(true);
        startCooldown(Math.max(1, Math.round((body?.data?.resendAfterMs ?? 60_000) / 1000)));
        return;
      }
      if (body?.code === 'EMAIL_TAKEN') setEmailTaken(true);
      setError(body?.error ?? 'Kode tidak bisa dikirim. Coba lagi.');
    } catch {
      setError('Kode tidak bisa dikirim. Periksa koneksi Anda.');
    } finally {
      setSending(false);
    }
  };

  const verifyCode = async () => {
    setError(null);
    setVerifying(true);
    try {
      const response = await fetch('/api/auth/register/otp/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), code }),
      });
      const body = await response.json().catch(() => null);
      if (response.ok) {
        setStep(3);
        return;
      }
      setError(body?.error ?? 'Kode belum sesuai.');
    } catch {
      setError('Kode tidak bisa diperiksa. Periksa koneksi Anda.');
    } finally {
      setVerifying(false);
    }
  };

  const createAccount = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          code,
          password,
          whatsappNumber: whatsapp.trim(),
        }),
      });
      const body = await response.json().catch(() => null);
      if (response.ok) {
        // Buat sesi langsung dari kredensial yang baru saja dibuat, supaya
        // "masuk dashboard" benar-benar terjadi dan bukan dipantulkan ke
        // halaman login oleh middleware.
        const session = await signIn('credentials', {
          redirect: false,
          email: email.trim().toLowerCase(),
          password,
        });
        if (session?.error) {
          router.push('/auth/login');
          return;
        }
        // Pilihan "langsung bayar": paket terpilih dibuka di Tagihan lewat
        // query param, sisanya masuk dashboard seperti biasa.
        if (payNow && selectedPlan) {
          router.push(`/dashboard/billing?plan=${encodeURIComponent(selectedPlan.code)}`);
        } else {
          router.push('/dashboard');
        }
        router.refresh();
        return;
      }
      if (body?.code === 'OTP_INVALID') {
        // Kode bisa kedaluwarsa di sela-sela mengisi kata sandi. Kembali ke
        // langkah email supaya user minta kode baru, tanpa kehilangan isian.
        setStep(2);
        setOtpSent(false);
      }
      setError(body?.error ?? 'Akun tidak bisa dibuat. Coba lagi.');
    } catch {
      setError('Akun tidak bisa dibuat. Periksa koneksi Anda.');
    } finally {
      setSubmitting(false);
    }
  };

  if (data && data.registrationEnabled === false) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--pp-paper)] px-4 py-10">
        <div className="w-full max-w-md rounded-xl border border-[var(--pp-ink)] bg-[var(--pp-white)] p-6">
          <h1 className="text-2xl font-bold">Pendaftaran ditutup</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Pendaftaran akun baru sedang ditutup oleh administrator. Hubungi admin untuk bantuan.
          </p>
          <Button asChild className="mt-4 min-h-11 w-full">
            <Link href="/auth/login">Kembali ke halaman masuk</Link>
          </Button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--pp-paper)] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6">
          <ol className="flex items-center gap-2 text-sm" aria-label="Langkah pendaftaran">
            {STEPS.map((label, index) => {
              const value = (index + 1) as 1 | 2 | 3;
              return (
                <li key={label} className="flex items-center gap-2">
                  <span
                    aria-current={step === value ? 'step' : undefined}
                    className={cn(
                      'font-semibold',
                      step === value ? 'text-[var(--pp-ink)]' : 'text-muted-foreground',
                    )}
                  >
                    {index + 1}. {label}
                  </span>
                  {index < STEPS.length - 1 && (
                    <span aria-hidden="true" className="text-muted-foreground">·</span>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <div className="rounded-xl border border-[var(--pp-ink)] bg-[var(--pp-white)] p-6">
          {loadError && <ErrorNotice id="load-error" message={loadError} />}

          {step === 1 && (
            <section aria-labelledby="register-step-title" className="space-y-4">
              <div>
                <h1 id="register-step-title" className="text-2xl font-bold">Coba gratis 14 hari</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Pilih paket yang ingin dipakai. Setelah ini pilih caranya: mulai dengan masa coba gratis,
                  atau langsung bayar lewat transfer jika sudah yakin.
                </p>
              </div>

              {plans.length === 0 && !loadError && (
                <p className="text-sm text-muted-foreground">Memuat daftar paket…</p>
              )}

              {plans.length > 0 && (
                <RadioGroup
                  value={planId}
                  onValueChange={setPlanId}
                  className="space-y-3"
                  aria-label="Pilihan paket"
                >
                  {plans.map((plan) => {
                    const selected = plan.id === planId;
                    return (
                      <Label
                        key={plan.id}
                        htmlFor={`plan-${plan.id}`}
                        className={cn(
                          'flex cursor-pointer items-start gap-3 rounded-lg border p-4 transition-colors',
                          selected
                            ? 'border-[var(--pp-ink)] bg-[var(--pp-highlight)]/25 shadow-[inset_0_0_0_1px_var(--pp-ink)]'
                            : 'border-[var(--pp-line)] hover:bg-[var(--pp-mint)]',
                        )}
                      >
                        <RadioGroupItem value={plan.id} id={`plan-${plan.id}`} className="mt-1" />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className="font-bold">{plan.name}</span>
                            <span className="text-sm font-semibold">
                              {formatRupiah(plan.priceMonthly)}
                              <span className="font-normal text-muted-foreground">/bulan</span>
                            </span>
                          </span>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {planFacts(plan).join(' · ') || plan.description || ''}
                          </span>
                        </span>
                      </Label>
                    );
                  })}
                </RadioGroup>
              )}

              <div className="grid gap-2">
                <Button
                  className="min-h-11 w-full"
                  disabled={!planId}
                  onClick={() => { setPayNow(false); setStep(2); }}
                >
                  Mulai coba 14 hari
                </Button>
                <Button
                  variant="outline"
                  className="min-h-11 w-full"
                  disabled={!planId}
                  onClick={() => { setPayNow(true); setStep(2); }}
                >
                  Langsung bayar lewat transfer
                </Button>
              </div>
              <p className="text-center text-xs text-muted-foreground">
                Keduanya lewat verifikasi email yang sama. Pembayaran transfer dilakukan di halaman Tagihan
                setelah akun jadi, dan admin yang memverifikasi buktinya.
              </p>
              <p className="text-center text-xs text-muted-foreground">
                Sudah punya akun?{' '}
                <Link href="/auth/login" className="font-semibold underline-offset-4 hover:underline">
                  Masuk
                </Link>
              </p>
            </section>
          )}

          {step === 2 && (
            <section aria-labelledby="register-email-title" className="space-y-4">
              <div>
                <h1 id="register-email-title" className="text-2xl font-bold">Email Anda</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  {otpSent
                    ? `Kode enam angka sudah dikirim ke ${email.trim()}. Masukkan kode untuk lanjut.`
                    : 'Kami kirim kode enam angka untuk memastikan email ini milik Anda.'}
                </p>
              </div>

              {!otpSent && (
                <div className="space-y-2">
                  <Label htmlFor="register-email">Email</Label>
                  <Input
                    id="register-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="nama@perusahaan.com"
                    aria-invalid={email.length > 0 && !emailValid}
                    aria-describedby="register-email-hint"
                  />
                  <p id="register-email-hint" className="text-xs text-muted-foreground">
                    Pakai email kerja yang bisa dibuka sekarang.
                  </p>
                </div>
              )}

              {otpSent && (
                <div className="space-y-2">
                  <Label htmlFor="register-code">Kode dari email</Label>
                  <Input
                    id="register-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={code}
                    onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
                    className="font-mono text-lg tracking-[0.3em]"
                    aria-describedby="register-code-hint"
                  />
                  <p id="register-code-hint" className="text-xs text-muted-foreground">
                    Kode berlaku 10 menit. Salin semua enam angkanya.
                  </p>
                </div>
              )}

              <ErrorNotice id="register-error" message={error} />

              {emailTaken && (
                <Button asChild variant="outline" className="min-h-11 w-full">
                  <Link href="/auth/login">Masuk dengan email ini</Link>
                </Button>
              )}

              {!otpSent && (
                <Button
                  className="min-h-11 w-full"
                  disabled={!emailValid || sending}
                  onClick={() => void sendCode()}
                >
                  {sending ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                  Kirim kode
                </Button>
              )}

              {otpSent && (
                <>
                  <Button
                    className="min-h-11 w-full"
                    disabled={!codeOk || verifying}
                    onClick={() => void verifyCode()}
                  >
                    {verifying ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                    Periksa kode
                  </Button>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => { setOtpSent(false); setError(null); setCode(''); }}
                    >
                      <ArrowLeft size={14} aria-hidden="true" /> Ganti email
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={sending || resendIn > 0}
                      onClick={() => void sendCode()}
                    >
                      {resendIn > 0 ? `Kirim kode baru dalam ${resendIn} detik` : 'Kirim kode baru'}
                    </Button>
                  </div>
                </>
              )}

              <Button
                type="button"
                variant="ghost"
                className="min-h-11 w-full"
                onClick={() => setStep(1)}
              >
                <ArrowLeft size={14} aria-hidden="true" /> Kembali pilih paket
              </Button>
            </section>
          )}

          {step === 3 && (
            <section aria-labelledby="register-account-title" className="space-y-4">
              <div>
                <h1 id="register-account-title" className="text-2xl font-bold">Kata sandi akun</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Satu langkah lagi. Setelah ini masa coba 14 hari langsung aktif dan Anda masuk ke dashboard.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="register-name">Nama Anda</Label>
                <Input
                  id="register-name"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Nama lengkap"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="register-whatsapp">Nomor WhatsApp</Label>
                <Input
                  id="register-whatsapp"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={whatsapp}
                  onChange={(event) => setWhatsapp(event.target.value)}
                  placeholder="0812-3456-7890 atau +62 812-3456-7890"
                  maxLength={40}
                  aria-invalid={whatsappTouched && !whatsappOk ? 'true' : undefined}
                  aria-describedby={whatsappTouched && !whatsappOk ? 'register-whatsapp-error' : undefined}
                />
                {whatsappTouched && !whatsappOk ? (
                  <ErrorNotice id="register-whatsapp-error" message={whatsappParsed.ok === false ? whatsappParsed.reason : 'Nomor WhatsApp tidak valid.'} />
                ) : (
                  <p id="register-whatsapp-hint" className="text-xs text-muted-foreground">
                    Wajib diisi: PesanPro adalah gateway WhatsApp, jadi admin perlu kontak aktif Anda.
                    Disimpan sebagai 62… dan hanya terlihat oleh Anda dan admin.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="register-password">Kata sandi</Label>
                <Input
                  id="register-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-describedby="register-password-hint"
                  aria-invalid={password.length > 0 && passwordProblem !== null}
                />
                <p id="register-password-hint" className="text-xs text-muted-foreground">
                  Minimal 10 karakter, ada huruf kecil, huruf besar, dan angka.
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="register-confirm">Ulangi kata sandi</Label>
                <Input
                  id="register-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  aria-invalid={confirmPassword.length > 0 && !passwordsMatch}
                />
                {confirmPassword.length > 0 && !passwordsMatch && (
                  <p role="alert" className="text-xs text-[var(--pp-danger)]">
                    Kata sandi belum sama.
                  </p>
                )}
              </div>

              {selectedPlan && (
                <p className="rounded-md border border-[var(--pp-line)] bg-[var(--pp-paper)] px-3 py-2 text-xs text-muted-foreground">
                  {payNow ? (
                    <>
                      Setelah akun jadi, Anda langsung diarahkan ke Tagihan untuk membayar paket{' '}
                      <span className="font-semibold text-foreground">{selectedPlan.name}</span> lewat transfer.
                    </>
                  ) : (
                    <>
                      Paket pilihan Anda: <span className="font-semibold text-foreground">{selectedPlan.name}</span>.
                      Selama masa coba, batas paket Trial yang berlaku. Aktifkan paket ini kapan saja di Tagihan.
                    </>
                  )}
                </p>
              )}

              <ErrorNotice id="register-account-error" message={error} />

              <Button
                className="min-h-11 w-full"
                disabled={!accountReady || submitting}
                onClick={() => void createAccount()}
              >
                {submitting ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                Buat akun dan mulai coba
              </Button>

              <Button
                type="button"
                variant="ghost"
                className="min-h-11 w-full"
                onClick={() => setStep(2)}
              >
                <ArrowLeft size={14} aria-hidden="true" /> Kembali ke email
              </Button>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
