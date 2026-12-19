import { NextRequest, NextResponse } from 'next/server';
import { requireServerUser, isUnauthorizedError } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  try {
    const user = await requireServerUser();

    const [campaigns, reviews] = await Promise.all([
      prisma.campaign.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.review.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return NextResponse.json({ campaigns, reviews });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[GET /api/marketing] Error:', error);
    return NextResponse.json({ error: 'Failed to load marketing data.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireServerUser();

    const body = await request.json().catch(() => null);
    if (!body?.name || !body?.content) {
      return NextResponse.json({ error: 'Campaign title and content are required.' }, { status: 400 });
    }

    const allowedStatuses = new Set(['DRAFT', 'SCHEDULED']);
    const status = typeof body.status === 'string' && allowedStatuses.has(body.status.toUpperCase())
      ? body.status.toUpperCase()
      : 'DRAFT';

    const campaign = await prisma.campaign.create({
      data: {
        organizationId: user.organizationId,
        name: String(body.name).trim(),
        channel: body.channel || 'WHATSAPP',
        status,
        subject: body.subject ? String(body.subject).trim() : null,
        content: String(body.content),
        targetAudience: body.targetAudience || 'ALL',
        totalRecipients: Number(body.totalRecipients) || 0,
        deliveredCount: 0,
        openedCount: 0,
        clickedCount: 0,
      },
    });

    return NextResponse.json(campaign, { status: 201 });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[POST /api/marketing] Error:', error);
    return NextResponse.json({ error: 'Failed to create campaign.' }, { status: 500 });
  }
}
