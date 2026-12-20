import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPaymentMethodsSnapshot, serializePaymentMethodsForPublic } from "@/lib/payment-methods";

export const dynamic = "force-dynamic";

/** Authenticated bank details for the billing dashboard. */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id || session.user.accountActive === false) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [config, methods, accounts] = await Promise.all([
    prisma.systemConfig.findUnique({
      where: { id: "default" },
      select: { paymentNote: true, supportWhatsapp: true },
    }),
    getPaymentMethodsSnapshot(),
    prisma.paymentAccount.findMany({
      where: { isActive: true },
      select: { id: true, bankName: true, accountNumber: true, accountHolder: true, isDefault: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    }),
  ]);

  return NextResponse.json(
    {
      data: {
        payment: {
          note: config?.paymentNote ?? "",
          accounts,
          methods: serializePaymentMethodsForPublic(methods),
          ready: methods.anyReady,
        },
        supportWhatsapp: config?.supportWhatsapp ?? "",
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
