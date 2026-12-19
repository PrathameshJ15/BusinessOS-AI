import { NextRequest, NextResponse } from 'next/server';
import { requireServerUser, isUnauthorizedError } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// ─── POST /api/marketing/reviews/[id]/reply — Persist review response ────────

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const user = await requireServerUser();

    const { id } = params;
    if (!id) {
      return NextResponse.json({ error: 'Review ID is required.' }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    const responseText = body?.responseText?.trim();
    if (!responseText) {
      return NextResponse.json({ error: 'Response text is required.' }, { status: 400 });
    }

    const existingReview = await prisma.review.findFirst({
      where: { id, organizationId: user.organizationId },
    });

    if (!existingReview) {
      return NextResponse.json({ error: 'Review not found in this organization.' }, { status: 404 });
    }

    const updated = await prisma.review.update({
      where: { id },
      data: { responseText },
    });

    return NextResponse.json(updated);
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[POST /api/marketing/reviews/:id/reply] Error:', error);
    return NextResponse.json({ error: 'Failed to persist review reply.' }, { status: 500 });
  }
}
