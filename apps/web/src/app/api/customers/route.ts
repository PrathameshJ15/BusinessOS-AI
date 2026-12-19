import { NextRequest, NextResponse } from 'next/server';
import { requireServerUser, isUnauthorizedError } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  try {
    const user = await requireServerUser();

    const customers = await prisma.customer.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json(customers);
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[GET /api/customers] Error:', error);
    return NextResponse.json({ error: 'Failed to load customers.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireServerUser();

    const body = await request.json().catch(() => null);
    if (!body?.name || !body?.email || !body?.phone) {
      return NextResponse.json({ error: 'Name, email, and phone are required.' }, { status: 400 });
    }

    const customer = await prisma.customer.create({
      data: {
        organizationId: user.organizationId,
        name: String(body.name).trim(),
        email: String(body.email).trim(),
        phone: String(body.phone).trim(),
        tags: Array.isArray(body.tags) ? body.tags : ['New Client'],
        status: 'ACTIVE',
        lifetimeValue: Number(body.lifetimeValue) || 0,
        totalBookings: 0,
      },
    });

    return NextResponse.json(customer, { status: 201 });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[POST /api/customers] Error:', error);
    return NextResponse.json({ error: 'Failed to create customer.' }, { status: 500 });
  }
}
