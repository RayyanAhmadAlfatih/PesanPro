import { auth } from "@/lib/auth";
import { getEffectiveEntitlement, resolveTenantId, SubscriptionInactiveError } from "@/lib/billing";
import { prisma } from "@/lib/prisma";
import { MediaLibrary } from "@/components/dashboard/media-library";

export default async function MediaPage() {
  const session = await auth();
  let storageLimitBytes: number | null = null;
  let usedBytes = 0;

  if (session?.user?.id && session.user.accountActive !== false) {
    try {
      // Display only: the media API remains the authority for quota and storage.
      // MEDIA_STORAGE_BYTES uses the epoch period shared with consumeUsage, so
      // read the same counter (consumed + reserved) that enforces the quota.
      const tenantId = await resolveTenantId(session.user.id);
      if (tenantId) {
        const periodStart = new Date("1970-01-01T00:00:00.000Z");
        const counter = await prisma.usageCounter.findUnique({
          where: {
            tenantId_feature_periodStart: {
              tenantId,
              feature: "MEDIA_STORAGE_BYTES",
              periodStart,
            },
          },
        });
        usedBytes = counter ? Number(counter.consumed + counter.reserved) : 0;
      }

      const entitlement = await getEffectiveEntitlement(session.user.id, "MEDIA_STORAGE_BYTES");
      storageLimitBytes = entitlement.enabled
        ? (entitlement.limit === null ? null : Number(entitlement.limit))
        : 0;
    } catch (error) {
      if (!(error instanceof SubscriptionInactiveError)) throw error;
      storageLimitBytes = 0;
    }
  }

  return <MediaLibrary storageLimitBytes={storageLimitBytes} usedBytes={usedBytes} />;
}
