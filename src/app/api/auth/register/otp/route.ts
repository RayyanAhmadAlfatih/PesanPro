import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp } from "@/lib/rate-limit";
import { requestRegistrationOtp } from "@/lib/registration-otp";

const schema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
});

/**
 * Publik by design: berjalan sebelum ada sesi. Proxy sudah meloloskan
 * /api/auth/* tanpa sesi.
 */
export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Masukkan email yang valid." }, { status: 400 });
  }

  const result = await requestRegistrationOtp({
    email: parsed.data.email,
    ip: getClientIp(request.headers),
    userAgent: request.headers.get("user-agent"),
  });

  if (result.ok) {
    return NextResponse.json({
      status: true,
      message: "Kode dikirim.",
      data: { resendAfterMs: result.resendAfterMs },
    });
  }

  switch (result.reason) {
    case "email_taken":
      return NextResponse.json(
        { error: "Email ini sudah terdaftar. Masuk, atau pakai email lain.", code: "EMAIL_TAKEN" },
        { status: 409 },
      );
    case "registration_disabled":
      return NextResponse.json(
        { error: "Pendaftaran sedang ditutup oleh administrator.", code: "REGISTRATION_DISABLED" },
        { status: 403 },
      );
    case "email_unavailable":
      return NextResponse.json(
        { error: "Pengiriman email belum dikonfigurasi. Hubungi administrator.", code: "EMAIL_UNAVAILABLE" },
        { status: 503 },
      );
    case "cooldown":
      return NextResponse.json(
        { error: "Tunggu sebentar sebelum minta kode lagi.", data: { retryAfterMs: result.retryAfterMs } },
        { status: 429 },
      );
    case "rate_limited":
      return NextResponse.json(
        { error: "Terlalu banyak permintaan kode. Coba lagi nanti.", data: { retryAfterMs: result.retryAfterMs } },
        { status: 429 },
      );
  }
}
