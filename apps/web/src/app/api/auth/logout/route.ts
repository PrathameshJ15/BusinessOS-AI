import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST() {
  const response = NextResponse.json({
    success: true,
    message: 'Authentication session successfully cleared.',
  });

  // Clear NextAuth cookies and any legacy auth cookies
  const cookiesToClear = [
    { name: 'saarthi_user_email', httpOnly: false, secure: false },
    { name: 'next-auth.session-token', httpOnly: true, secure: false },
    { name: '__Secure-next-auth.session-token', httpOnly: true, secure: true },
    { name: 'next-auth.csrf-token', httpOnly: true, secure: false },
    { name: '__Host-next-auth.csrf-token', httpOnly: true, secure: true },
    { name: 'next-auth.callback-url', httpOnly: true, secure: false },
    { name: '__Secure-next-auth.callback-url', httpOnly: true, secure: true },
  ];

  for (const c of cookiesToClear) {
    response.cookies.set(c.name, '', {
      path: '/',
      maxAge: 0,
      httpOnly: c.httpOnly,
      secure: c.secure,
      sameSite: 'lax',
    });
  }

  return response;
}
