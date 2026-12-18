import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getUserByApiKey } from "@/lib/api-key-auth";
import { getRequiredApiScope } from "@/lib/api-scope-policy";
import { checkPersistentRateLimit, getClientIp, rateLimitHeaders } from "@/lib/rate-limit";
import { consumeUsage, QuotaExceededError } from "@/lib/usage";
import { EntitlementDeniedError, requireEntitlement, SubscriptionInactiveError } from "@/lib/billing";
import { canAccessDashboardPath } from "@/lib/access-policy";
import { isSameOriginRequest } from "@/lib/api-auth";

export async function proxy(request: NextRequest) {
    const { pathname } = request.nextUrl;

    // Infrastructure probes must work without a user session or API quota.
    // `/api/health` is the bare liveness endpoint most uptime checkers and load
    // balancers probe by default; keep the match exact so no sibling route is
    // accidentally opened. The route handler answers with a single status field
    // and nothing about tenants, sessions, storage, workers, or versions.
    if (
        (request.method === "GET" || request.method === "HEAD") &&
        (pathname === "/api/health" || pathname === "/api/health/live" || pathname === "/api/health/ready")
    ) {
        return NextResponse.next();
    }

    // Public routes that don't require authentication
    const publicRoutes = [
        "/auth/login",
        "/auth/register",
        "/auth/forgot-password",
        "/auth/reset-password",
        "/api/auth",
        "/api/test",
        "/terms",
        "/privacy",
    ];

    // Check if it's a public route
    const isPublicRoute = publicRoutes.some(route => pathname.startsWith(route));

    // Allow Next.js internals and favicon only
    if (
        pathname.startsWith("/_next") ||
        pathname === "/favicon.ico"
    ) {
        return NextResponse.next();
    }

    // Allow static asset requests in any directory, not just the root. The
    // previous check used `pathname.lastIndexOf("/") === 0`, which only let
    // through files like `/vercel.svg` and redirected every nested asset
    // (`/brand/logo-lockup.png`, `/templates/*`) to the login page. That is
    // what made the public landing page show broken images.
    const staticExtensions = [".svg", ".ico", ".png", ".jpg", ".jpeg", ".webp", ".woff", ".woff2", ".ttf", ".txt", ".xml"];
    if (staticExtensions.some(ext => pathname.endsWith(ext))) {
        return NextResponse.next();
    }

    // API routes: Check for API key or session
    if (pathname.startsWith("/api/")) {
        // Machine-only routes perform their own constant-time secret validation.
        if (pathname.startsWith("/api/internal/")) {
            return NextResponse.next();
        }

        // Public onboarding payload for the sign-up screen. It cannot require
        // a session or API key, and the publicRoutes list below does not help
        // API paths because this API branch runs first.
        if (pathname === "/api/public/onboarding") {
            return NextResponse.next();
        }

        // Public download of the WordPress integration plugin. Developers read
        // the public guide before they have an account, and the plugin is an
        // open integration artifact, not tenant data.
        if (pathname.startsWith("/api/public/plugin/")) {
            return NextResponse.next();
        }

        // Public download of the Google Forms Apps Script connector, with the
        // same rationale as the WordPress plugin archive above.
        if (pathname.startsWith("/api/public/integration/")) {
            return NextResponse.next();
        }

        // Order dari halaman katalog publik (/k/<slug>) dibuat pelanggan tanpa
        // akun. Route-nya sendiri yang membatasi per IP dan per katalog,
        // memvalidasi input, dan menahan stok secara atomik. Bypass sempit:
        // hanya POST order katalog.
        if (request.method === "POST" && /^\/api\/public\/catalog\/[a-z0-9-]+\/orders$/.test(pathname)) {
            return NextResponse.next();
        }

        // Skip auth endpoints
        if (pathname.startsWith("/api/auth") || pathname.startsWith("/api/test")) {
            return NextResponse.next();
        }

        // Code-free connectors (Contact Form 7, WooCommerce, Google Forms,
        // WordPress) authenticate with `x-integration-token`, a hashed,
        // tenant-scoped credential the route verifies itself along with the
        // connector type, revocation, expiry, and entitlements. The proxy has
        // no way to validate it, and requiring a dashboard session here made
        // every connector fail with 401 before its handler ever ran — which
        // the WordPress plugin then recorded as a permanent failure. Keep the
        // bypass narrow: POST on connector paths only. Token management
        // (`/api/v1/integration-tokens`) still needs a session or API key.
        if (request.method === "POST" && pathname.startsWith("/api/v1/integrations/")) {
            const ip = getClientIp(request.headers);
            const integrationLimit = 120;
            const limit = await checkPersistentRateLimit(`integration-connector:${ip}`, integrationLimit, 60_000);
            if (!limit.success) {
                return NextResponse.json({ error: "Too many integration requests", code: "RATE_LIMITED" }, {
                    status: 429,
                    headers: rateLimitHeaders(limit, integrationLimit),
                });
            }
            return NextResponse.next();
        }

        // Check for API key in header
        const apiKey = request.headers.get("x-api-key");
        if (apiKey) {
            const ip = getClientIp(request.headers);
            const apiKeyUser = await getUserByApiKey(apiKey, ip);
            if (!apiKeyUser) {
                return NextResponse.json({ error: "Invalid, expired, revoked, or IP-restricted API key", code: "INVALID_API_KEY" }, { status: 401 });
            }

            const requiredScope = getRequiredApiScope(request.method, pathname);
            if (!requiredScope || !apiKeyUser.apiKeyScopes?.includes(requiredScope)) {
                return NextResponse.json({ error: "API key scope does not allow this operation", code: "SCOPE_FORBIDDEN" }, { status: 403 });
            }

            let packageRateLimit: number;
            try {
                const entitlement = await requireEntitlement(apiKeyUser.id, "API_REQUESTS_PER_MINUTE");
                packageRateLimit = entitlement.limit === null ? 300 : Number(entitlement.limit);
            } catch (error) {
                if (error instanceof EntitlementDeniedError || error instanceof SubscriptionInactiveError) {
                    return NextResponse.json({ error: error.message, code: "ENTITLEMENT_DENIED" }, { status: 403 });
                }
                throw error;
            }
            const rateLimit = await checkPersistentRateLimit(`developer-api:${apiKeyUser.id}`, packageRateLimit, 60_000);
            if (!rateLimit.success) {
                return NextResponse.json({ error: "Developer API rate limit exceeded", code: "RATE_LIMITED" }, {
                    status: 429,
                    headers: rateLimitHeaders(rateLimit, packageRateLimit),
                });
            }

            try {
                await consumeUsage({
                    userId: apiKeyUser.id,
                    feature: "API_REQUESTS_MONTHLY",
                    apiKeyId: apiKeyUser.apiKeyId,
                    meta: { method: request.method, endpoint: pathname, ip },
                });
            } catch (error) {
                if (error instanceof QuotaExceededError) {
                    return NextResponse.json({ error: "Developer API quota exceeded", code: "QUOTA_EXCEEDED", limit: error.limit.toString() }, { status: 429 });
                }
                if (error instanceof EntitlementDeniedError || error instanceof SubscriptionInactiveError) {
                    return NextResponse.json({ error: error.message, code: "ENTITLEMENT_DENIED" }, { status: 403 });
                }
                throw error;
            }

            const response = NextResponse.next();
            for (const [name, value] of Object.entries(rateLimitHeaders(rateLimit, packageRateLimit))) response.headers.set(name, value);
            return response;
        }

        // Check for session auth
        const session = await auth();
        if (!session?.user || session.user.accountActive === false) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // CSRF defence at the edge: a browser silently attaches the session
        // cookie to cross-site requests too, so every cookie-authenticated
        // state-changing API call must originate from this app. API-key
        // requests (handled above) never reach this branch. Requests without
        // Origin/Referer must carry `Sec-Fetch-Site: same-origin` to pass.
        // Route handlers enforce the same rule again (defence in depth).
        if (!isSameOriginRequest(request)) {
            return NextResponse.json(
                { error: "Cross-origin state-changing request with session cookie is rejected", code: "CSRF_ORIGIN_REJECTED" },
                { status: 403 },
            );
        }

        // Session-authenticated traffic gets the same per-minute ceiling as the
        // developer API default, so an authenticated tenant cannot hammer
        // expensive parse/read endpoints through the dashboard cookie alone.
        const sessionRateLimit = await checkPersistentRateLimit(`session-api:${session.user.id}`, 300, 60_000);
        if (!sessionRateLimit.success) {
            return NextResponse.json({ error: "Too many requests", code: "RATE_LIMITED" }, {
                status: 429,
                headers: rateLimitHeaders(sessionRateLimit, 300),
            });
        }

        return NextResponse.next();
    }

    // Dashboard routes: Require login
    if (pathname.startsWith("/dashboard")) {
        const session = await auth();

        if (!session?.user || session.user.accountActive === false) {
            const loginUrl = new URL("/auth/login", request.url);
            loginUrl.searchParams.set("callbackUrl", pathname);
            return NextResponse.redirect(loginUrl);
        }

        if (!canAccessDashboardPath(session.user.role, pathname)) {
            return NextResponse.redirect(new URL("/dashboard", request.url));
        }

        return NextResponse.next();
    }

    // The landing page, /docs, /terms, and /privacy stay reachable while
    // signed in. Forcing "/" to /dashboard hid the marketing page and the
    // public guides behind a logout, so logged-in users could only reach the
    // dashboard. The dashboard link in the header is how signed-in users get
    // back to the app.

    // Public routes
    if (isPublicRoute) {
        const session = await auth();
        if (session?.user && session.user.accountActive !== false && (pathname.startsWith("/auth/login") || pathname.startsWith("/auth/register"))) {
            return NextResponse.redirect(new URL("/dashboard", request.url));
        }
        return NextResponse.next();
    }

    // Everything left is either a public page or a path that does not exist.
    // Dashboard and API routes are handled above, so nothing here needs
    // protection. Redirecting unknown paths to the login page hid real 404s
    // and also broke /robots.txt, /sitemap.xml, and /error; let Next.js render
    // its not-found page instead.
    return NextResponse.next();
}

export const config = {
    matcher: [
        "/((?!_next/static|_next/image|favicon.ico).*)",
    ],
};
