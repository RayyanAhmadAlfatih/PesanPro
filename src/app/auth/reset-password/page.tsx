import Link from "next/link";
import { checkPasswordResetToken } from "@/lib/password-reset";
import { ResetPasswordForm } from "./reset-password-form";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token = "" } = await searchParams;
  const tokenValid = await checkPasswordResetToken(token);
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f4f7ef] px-4">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(90,138,70,0.24),transparent_42%),radial-gradient(circle_at_bottom_left,rgba(212,225,177,0.5),transparent_45%)]" />
      <section className="relative w-full max-w-md rounded-[2rem] border border-white/70 bg-white/85 p-8 shadow-2xl shadow-[#315b2c]/10 backdrop-blur-xl">
        {tokenValid ? (
          <ResetPasswordForm token={token} />
        ) : (
          <div className="text-center">
            <h1 className="text-2xl font-bold text-[#1d2c1b]">Tautan reset tidak berlaku</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Tautan ini sudah dipakai atau kedaluwarsa. Minta tautan baru, berlaku 30 menit.
            </p>
            <Link
              href="/auth/forgot-password"
              className="mt-7 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#315b2c] px-4 font-medium text-white hover:bg-[#284b25]"
            >
              Minta tautan reset baru
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
