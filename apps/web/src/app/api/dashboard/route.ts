import { NextRequest, NextResponse } from 'next/server';
import { requireServerUser, isUnauthorizedError } from '@/lib/auth';
import { getDashboardStats } from '@/lib/data/dashboard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const user = await requireServerUser();
    const stats = await getDashboardStats(user.organizationId, user.id);

    return NextResponse.json({
      user,
      stats,
    });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[GET /api/dashboard] Error:', error);
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    );
  }
}
