import { NextRequest, NextResponse } from "next/server";
import { otpVerifySchema } from "@/lib/otp-input";
import { verifyRegistrationOtp } from "@/lib/registration-otp";
import { getClientIp } from "@/lib/rate-limit";

/**
 * Langkah tengah alur daftar: kode yang benar membuka langkah kata sandi.
 * Kodenya belum dibakar di sini supaya user bisa mundur-maju tanpa minta kode
 * baru; pembakaran terjadi di langkah terakhir, di transaksi yang sama dengan
 * pembuatan akun.
 */
export async function POST(request: NextRequest) {
  const parsed = otpVerifySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Kode harus enam angka." }, { status: 400 });
  }

  const result = await verifyRegistrationOtp({
    email: parsed.data.email,
    code: parsed.data.code,
    ip: getClientIp(request.headers),
    userAgent: request.headers.get("user-agent"),
  });

  if (result.ok) {
    return NextResponse.json({ status: true, message: "Kode sesuai." });
  }

  switch (result.reason) {
    case "no_challenge":
      return NextResponse.json(
        { error: "Kode belum diminta atau sudah dipakai. Minta kode baru.", code: "NO_CHALLENGE" },
        { status: 400 },
      );
    case "expired":
      return NextResponse.json(
        { error: "Kode kedaluwarsa. Minta kode baru.", code: "EXPIRED" },
        { status: 400 },
      );
    case "attempts_exhausted":
      return NextResponse.json(
        { error: "Kesempatan menebak habis. Minta kode baru.", code: "ATTEMPTS_EXHAUSTED" },
        { status: 429 },
      );
    case "rate_limited":
      return NextResponse.json({ error: "Terlalu banyak percobaan. Coba lagi nanti." }, { status: 429 });
    case "wrong_code":
      return NextResponse.json(
        {
          error: `Kode belum sesuai. Sisa ${result.attemptsRemaining ?? 0} kesempatan.`,
          data: { attemptsRemaining: result.attemptsRemaining ?? 0 },
        },
        { status: 400 },
      );
  }
}
