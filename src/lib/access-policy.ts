export const ACTIVE_ACCOUNT_ROLES = ["SUPERADMIN", "USER"] as const;

export type ActiveAccountRole = (typeof ACTIVE_ACCOUNT_ROLES)[number];

const SUPERADMIN_DASHBOARD_PREFIXES = [
  "/dashboard/superadmin",
  "/dashboard/users",
  "/dashboard/commercial",
  "/dashboard/settings",
  "/dashboard/system-monitor",
  "/dashboard/notifications",
  "/dashboard/announcements",
] as const;

const TENANT_DASHBOARD_PREFIXES = [
  "/dashboard/sessions",
  "/dashboard/message-queue",
  "/dashboard/broadcast",
  "/dashboard/autoreply",
  "/dashboard/scheduler",
  "/dashboard/integrations",
  "/dashboard/catalog",
  "/dashboard/billing",
  "/dashboard/inbox",
  "/dashboard/security",
] as const;

const REMOVED_DASHBOARD_FEATURE_PREFIXES = [
  "/dashboard/sticker",
  "/dashboard/contacts",
  "/dashboard/groups",
  "/dashboard/bot-settings",
  "/dashboard/profile",
  "/dashboard/chat",
  "/dashboard/campaigns",
  "/dashboard/labels",
] as const;

// Features kept in the database for compatibility but no longer sold or shown.
// MEDIA_STORAGE_BYTES is retired: PesanPro deletes media after it is delivered
// instead of renting storage. MEDIA_MAX_UPLOAD_BYTES is retired too: upload
// limits are per file type (100 MB image, 64 MB video, 500 MB document) and no
// longer vary per plan.
const LEGACY_COMMERCIAL_FEATURES = new Set(["STAFF", "MEDIA_STORAGE_BYTES", "MEDIA_MAX_UPLOAD_BYTES"]);

export function isSuperadmin(role: unknown): role is "SUPERADMIN" {
  return role === "SUPERADMIN";
}

export function isActiveAccountRole(role: unknown): role is ActiveAccountRole {
  return typeof role === "string" && ACTIVE_ACCOUNT_ROLES.includes(role as ActiveAccountRole);
}

export function isSuperadminDashboardPath(pathname: string): boolean {
  return SUPERADMIN_DASHBOARD_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isRemovedDashboardFeaturePath(pathname: string): boolean {
  return REMOVED_DASHBOARD_FEATURE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isTenantDashboardPath(pathname: string): boolean {
  return TENANT_DASHBOARD_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function canAccessDashboardPath(role: unknown, pathname: string): boolean {
  if (!isActiveAccountRole(role)) return false;
  if (isRemovedDashboardFeaturePath(pathname)) return false;
  if (isSuperadmin(role)) return true;
  return !isSuperadminDashboardPath(pathname);
}

export function isCommercialFeatureVisible(feature: string): boolean {
  return !LEGACY_COMMERCIAL_FEATURES.has(feature);
}
