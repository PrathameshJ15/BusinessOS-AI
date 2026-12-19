import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';

// Explicit public routes that never require authentication
const PUBLIC_EXACT_PATHS = [
  '/',
  '/login',
  '/signup',
  '/register',
];

// Public route prefixes
const PUBLIC_PREFIXES = [
  '/site',                // Public business storefronts (e.g. /site/lumina-luxe)
  '/go',                  // Public marketing smart links (e.g. /go/promo)
  '/api/auth',            // NextAuth authentication endpoints (session, csrf, signin, callback, register, logout)
  '/api/health',          // Health check endpoint
  '/api/billing/webhook', // Razorpay webhook receiver (verified via HMAC signature)
  '/api/analytics/track', // Public visit tracking telemetry
  '/api/site',            // Public storefront API
];

// Map of legacy or friendly shortcut routes to actual dashboard destination
const SHORTCUT_ROUTES: Record<string, string> = {
  '/crm': '/dashboard/customers',
  '/leads': '/dashboard/customers',
  '/customers': '/dashboard/customers',
  '/bookings': '/dashboard/bookings',
  '/marketing': '/dashboard/marketing',
  '/website': '/dashboard/website',
  '/ai': '/dashboard/ai',
  '/settings': '/dashboard/settings',
  '/billing': '/dashboard/settings',
};

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // 1. Bypass static resources and asset files
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/static') ||
    pathname.match(/\.(?:ico|png|jpg|jpeg|svg|webp|css|js|txt)$/)
  ) {
    return NextResponse.next();
  }

  // 2. Allow explicitly public routes (Landing, Login, Signup, Register)
  if (PUBLIC_EXACT_PATHS.includes(pathname)) {
    return NextResponse.next();
  }

  // Check public prefixes
  for (const prefix of PUBLIC_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) {
      return NextResponse.next();
    }
  }

  // 3. Resolve destination if user accessed a shortcut URL (/crm, /bookings, etc.)
  const resolvedTarget = SHORTCUT_ROUTES[pathname];
  const targetDestination = resolvedTarget || pathname;

  // 4. Strictly verify signed NextAuth JWT cookie (fail closed if NEXTAUTH_SECRET is unset)
  const secret = process.env.NEXTAUTH_SECRET;
  const token = secret ? await getToken({ req: request, secret }) : null;
  const isAuthenticated = Boolean(token?.email);

  // 5. Handle Unauthenticated Requests
  if (!isAuthenticated) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        {
          error: 'Unauthorized. Please sign in to access this API.',
          code: 'UNAUTHORIZED',
        },
        { status: 401 }
      );
    }

    const loginUrl = new URL('/login', request.url);
    const callbackPath = targetDestination + (resolvedTarget ? '' : search);
    loginUrl.searchParams.set('callbackUrl', callbackPath);
    loginUrl.searchParams.set('error', 'Unauthorized');
    return NextResponse.redirect(loginUrl);
  }

  // 6. Handle Authenticated Shortcut Redirects (e.g. /crm -> /dashboard/customers)
  if (resolvedTarget) {
    return NextResponse.redirect(new URL(resolvedTarget + search, request.url));
  }

  // 7. Attach Anti-Cache Security Headers on Protected Pages to defeat BFCache after logout
  const response = NextResponse.next();
  if (
    pathname.startsWith('/dashboard') ||
    pathname === '/onboarding' ||
    pathname === '/pay'
  ) {
    response.headers.set(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0'
    );
    response.headers.set('Pragma', 'no-cache');
    response.headers.set('Expires', '0');
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
