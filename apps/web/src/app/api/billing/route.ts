import { NextResponse } from 'next/server';
import { requireServerUser, isUnauthorizedError } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// ─── GET /api/billing — Retrieve Organization Subscription & Invoices ─────────

export async function GET() {
  try {
    const user = await requireServerUser();

    let subscription = await prisma.subscription.findUnique({
      where: { organizationId: user.organizationId },
    });

    if (!subscription) {
      subscription = await prisma.subscription.create({
        data: {
          organizationId: user.organizationId,
          plan: 'FREE',
          status: 'ACTIVE',
          amount: 0,
          currency: 'INR',
        },
      });
    }

    const invoices = await prisma.invoice.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      subscription,
      invoices,
    });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[GET /api/billing] Error:', error);
    return NextResponse.json({ error: 'Failed to retrieve billing information.' }, { status: 500 });
  }
}
