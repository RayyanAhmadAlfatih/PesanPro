import { auth } from "@/lib/auth";
import { Navbar } from "@/components/dashboard/navbar";
import { SessionProvider } from "@/components/dashboard/session-provider";
import { SidebarProvider } from "@/components/dashboard/sidebar-context";
import { SidebarShell } from "@/components/dashboard/sidebar-shell";
import { WhatsNewModal } from "@/components/dashboard/whats-new-modal";
import { DeadLetterModal } from "@/components/dashboard/dead-letter-modal";
import { getActiveAnnouncementForUser, type ActiveAnnouncement } from "@/lib/announcement-service";
import { getBillingSnapshot } from "@/lib/billing";
import { activationCycleLabel, formatActivationAmount, shouldShowActivationWait } from "@/lib/pending-activation";
import { ActivationWaitView } from "@/components/dashboard/activation-wait-view";
import { TrialLockedGate } from "@/components/dashboard/trial-locked-gate";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { Toaster } from "sonner";
import pkg from "../../../package.json";


export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const session = await auth();
    const systemConfig = await prisma.systemConfig.findUnique({ where: { id: "default" } });
    const appName = systemConfig?.appName || "PesanPro";

    // Keputusan pemilik 6 Nov 2026: akun dengan paket PENDING yang buktinya
    // masih diperiksa berhenti di halaman tunggu, bukan dashboard kerja.
    // Dijalankan di layout supaya gate-nya berlaku untuk semua rute /dashboard.
    let activationWait: React.ReactNode = null;
    // Trial yang habis atau ditolak mengunci dashboard juga, tapi tiga halaman
    // (Tagihan, Pengaturan, Bantuan) tetap terbuka supaya akun bisa dipulihkan
    // tanpa bantuan admin.
    let trialLocked = false;
    let trialDenied = false;
    const userId = session?.user?.id;
    if (userId) {
        const billing = await getBillingSnapshot(userId).catch(() => null);
        if (billing?.plan.code === "TRIAL" && billing.status === "EXPIRED") {
            trialLocked = true;
            trialDenied = Boolean(billing.trialDeniedAt);
        }
        const pendingVerification =
            billing?.plan.code === "PENDING"
                ? await prisma.paymentVerification
                    .findFirst({
                        where: { userId, status: "PENDING" },
                        orderBy: { createdAt: "desc" },
                        include: { plan: true, bankAccount: true },
                    })
                    .catch(() => null)
                : null;
        if (shouldShowActivationWait(billing?.plan.code, pendingVerification !== null) && pendingVerification) {
            activationWait = (
                <ActivationWaitView
                    planName={pendingVerification.plan?.name ?? "paket"}
                    amountLabel={formatActivationAmount(Number(pendingVerification.amount))}
                    cycleLabel={activationCycleLabel(pendingVerification.billingCycle)}
                    bank={pendingVerification.bankAccount}
                    supportWhatsapp={systemConfig?.supportWhatsapp ?? ""}
                />
            );
        }
    }

    // A popup is never worth failing the whole dashboard over, so this one
    // lookup degrades to "no announcement" instead of throwing.
    let announcement: ActiveAnnouncement | null = null;
    if (session?.user?.id && session.user.accountActive !== false) {
        try {
            announcement = await getActiveAnnouncementForUser(session.user.id);
        } catch (error) {
            logger.error("Announcement", "Failed to load the active announcement:", error);
        }
    }

    return (
        <SessionProvider>
            <SidebarProvider>
                {/* h-dvh: tinggi mengikuti viewport nyata. 100vh di ponsel
                    lebih tinggi dari layar terlihat sehingga bagian bawah
                    sidebar bisa terpotong dan tak terjangkau. */}
                <div className="pp-dashboard flex h-dvh overflow-hidden bg-background" suppressHydrationWarning={true}>
                    <SidebarShell
                        appName={appName}
                        userName={session?.user?.name}
                        userEmail={session?.user?.email}
                        version={pkg.version}
                        userRole={session?.user?.role}
                    />
                    <div className="flex min-w-0 flex-1 flex-col overflow-hidden" suppressHydrationWarning={true}>
                        <Navbar appName={appName} />
                        <main className="styled-scrollbar flex-1 overflow-auto">
                            <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-9 lg:py-8">
                                {activationWait ?? (
                                    <TrialLockedGate locked={trialLocked} denied={trialDenied}>
                                        {children}
                                    </TrialLockedGate>
                                )}
                            </div>
                        </main>
                    </div>
                    <WhatsNewModal announcement={announcement} />
                    <DeadLetterModal />
                    <Toaster toastOptions={{ className: "!border !border-[var(--pp-ink)] !bg-[var(--pp-highlight)] !text-[var(--pp-ink)] !shadow-[2px_2px_0_var(--pp-ink)]" }} />
                </div>
            </SidebarProvider>
        </SessionProvider>
    );
}
