import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { EntitlementDeniedError, SubscriptionInactiveError } from "@/lib/billing";
import { getMediaUploadCaps, getMediaUploadLimits } from "@/lib/media-upload-policy";

/**
 * Batas unggahan untuk pemeriksaan awal di peramban. Server tetap sumber
 * kebenaran; endpoint ini hanya kenyamanan, dan batasnya kini per jenis file
 * serta sama untuk semua paket.
 */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id || session.user.accountActive === false) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const caps = getMediaUploadCaps();
  let canUpload = true;
  try {
    await getMediaUploadLimits(session.user.id);
  } catch (error) {
    // Akun belum aktif atau izin unggah ditolak: batas tetap dilaporkan,
    // tapi unggahan ditutup. Kesalahan lain dibiarkan naik.
    if (!(error instanceof SubscriptionInactiveError) && !(error instanceof EntitlementDeniedError)) throw error;
    canUpload = false;
  }

  return NextResponse.json({
    data: {
      canUpload,
      limits: {
        image: caps.imageBytes,
        video: caps.videoBytes,
        audio: caps.audioBytes,
        document: caps.documentBytes,
      },
      platformLimitBytes: caps.platformLimitBytes,
    },
  }, { headers: { "cache-control": "no-store" } });
}
