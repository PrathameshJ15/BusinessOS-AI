import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth-options';
import { requireServerUser, isUnauthorizedError } from '@/lib/auth';
import { updateUser } from '@/lib/data/users';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// ─── GET /api/user — Get current authenticated user details from database ──

export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    const user = await requireServerUser();
    return NextResponse.json({
      ...user,
      isGoogleAuth: Boolean(session?.user?.email && session.user.email.toLowerCase() === user.email.toLowerCase()),
    });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[GET /api/user] Error:', error);
    return NextResponse.json({ error: 'Failed to retrieve user context.' }, { status: 500 });
  }
}

// ─── PATCH /api/user — Update current authenticated user's profile ───────────

export async function PATCH(request: NextRequest) {
  try {
    const currentUser = await requireServerUser();
    const body = await request.json().catch(() => ({}));

    // Prevent arbitrary email hijacking through profile PATCH
    const updatedDbUser = await updateUser(currentUser.id, {
      name: body.name,
      image: body.image,
      avatarUrl: body.avatarUrl,
      phone: body.phone,
    });

    const updatedUser = {
      ...currentUser,
      name: updatedDbUser.name,
      email: updatedDbUser.email,
      image: updatedDbUser.image || updatedDbUser.avatarUrl,
      avatarUrl: updatedDbUser.avatarUrl || updatedDbUser.image,
      phone: updatedDbUser.phone,
    };

    return NextResponse.json({ success: true, user: updatedUser });
  } catch (error: any) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[PATCH /api/user] Error:', error);
    return NextResponse.json({ error: 'Failed to update user settings.' }, { status: 500 });
  }
}

// Account impersonation via POST /api/user is disabled. Users must sign out and re-authenticate.
export async function POST() {
  return NextResponse.json(
    { error: 'Direct account switching is disabled for security. Please sign out and sign in with the target account.' },
    { status: 403 }
  );
}
