import { NextRequest, NextResponse } from 'next/server';
import { requireServerUser, isUnauthorizedError } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// ─── GET /api/bookings — Fetch organization appointments, services & staff ──

export async function GET() {
  try {
    const user = await requireServerUser();

    const [bookings, services, staff] = await Promise.all([
      prisma.booking.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { startTime: 'asc' },
      }),
      prisma.service.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { name: 'asc' },
      }),
      prisma.staff.findMany({
        where: { organizationId: user.organizationId },
        orderBy: { name: 'asc' },
      }),
    ]);

    return NextResponse.json({ bookings, services, staff });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[GET /api/bookings] Error:', error);
    return NextResponse.json({ error: 'Failed to load bookings.' }, { status: 500 });
  }
}

// ─── POST /api/bookings — Schedule appointment with conflict detection ──────

export async function POST(request: NextRequest) {
  try {
    const user = await requireServerUser();

    const body = await request.json().catch(() => null);
    if (!body?.customerName || !body?.serviceId) {
      return NextResponse.json({ error: 'Customer name and service offering are required.' }, { status: 400 });
    }

    const service = await prisma.service.findFirst({
      where: { id: body.serviceId, organizationId: user.organizationId },
    });

    if (!service) {
      return NextResponse.json({ error: 'Selected service not found in this workspace.' }, { status: 404 });
    }

    const totalAmount = body.totalAmount !== undefined ? Number(body.totalAmount) : service.price;
    const durationMinutes = service.durationMinutes || 60;

    let staffMember = body.staffId
      ? await prisma.staff.findFirst({
          where: { id: body.staffId, organizationId: user.organizationId },
        })
      : null;

    if (!staffMember) {
      staffMember = await prisma.staff.findFirst({
        where: { organizationId: user.organizationId, isAvailable: true },
      });
    }

    const resolvedStaffId = staffMember?.id || 'unassigned';
    const resolvedStaffName = staffMember?.name || 'Unassigned';

    let startDateTime = body.startTime ? new Date(body.startTime) : new Date();
    if (isNaN(startDateTime.getTime())) {
      return NextResponse.json({ error: 'Invalid appointment startTime.' }, { status: 400 });
    }

    let endDateTime = body.endTime
      ? new Date(body.endTime)
      : new Date(startDateTime.getTime() + durationMinutes * 60 * 1000);
    if (isNaN(endDateTime.getTime()) || endDateTime <= startDateTime) {
      endDateTime = new Date(startDateTime.getTime() + durationMinutes * 60 * 1000);
    }

    // Slot conflict detection for assigned staff within the same organization
    if (resolvedStaffId !== 'unassigned') {
      const conflict = await prisma.booking.findFirst({
        where: {
          organizationId: user.organizationId,
          staffId: resolvedStaffId,
          status: { notIn: ['CANCELLED', 'REJECTED'] },
          AND: [{ startTime: { lt: endDateTime } }, { endTime: { gt: startDateTime } }],
        },
      });

      if (conflict) {
        const conflictStartStr = conflict.startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const conflictEndStr = conflict.endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        return NextResponse.json(
          {
            error: `Appointment Conflict: Staff member "${resolvedStaffName}" is already scheduled for "${conflict.serviceName}" between ${conflictStartStr} and ${conflictEndStr}. Please choose another time slot or staff member.`,
            conflictId: conflict.id,
          },
          { status: 409 }
        );
      }
    }

    const customerId = body.customerId ? String(body.customerId) : '';
    const booking = await prisma.booking.create({
      data: {
        organizationId: user.organizationId,
        customerId,
        customerName: String(body.customerName).trim(),
        customerPhone: body.customerPhone ? String(body.customerPhone).trim() : '',
        serviceId: service.id,
        serviceName: service.name,
        staffId: resolvedStaffId,
        staffName: resolvedStaffName,
        startTime: startDateTime,
        endTime: endDateTime,
        status: body.status || 'CONFIRMED',
        paymentStatus: body.paymentStatus || 'UNPAID',
        totalAmount,
        notes: body.notes?.trim() || 'Booked via Saarthi AI Smart Scheduler',
      },
    });

    if (customerId) {
      await prisma.customer
        .updateMany({
          where: { id: customerId, organizationId: user.organizationId },
          data: {
            totalBookings: { increment: 1 },
            lastActivityAt: new Date(),
          },
        })
        .catch((custErr) => {
          console.error('[POST /api/bookings] Customer update non-fatal error:', custErr);
        });
    }

    return NextResponse.json(booking, { status: 201 });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[POST /api/bookings] Error:', error);
    return NextResponse.json({ error: 'Failed to create booking appointment.' }, { status: 500 });
  }
}

// ─── PATCH /api/bookings — Update booking payment status or appointment status ─

export async function PATCH(request: NextRequest) {
  try {
    const user = await requireServerUser();

    const body = await request.json().catch(() => null);
    if (!body?.id) {
      return NextResponse.json({ error: 'Booking ID is required.' }, { status: 400 });
    }

    const updated = await prisma.booking.updateMany({
      where: { id: body.id, organizationId: user.organizationId },
      data: {
        ...(body.paymentStatus && { paymentStatus: body.paymentStatus }),
        ...(body.status && { status: body.status }),
      },
    });

    if (updated.count === 0) {
      return NextResponse.json({ error: 'Booking not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true, count: updated.count });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[PATCH /api/bookings] Error:', error);
    return NextResponse.json({ error: 'Failed to update booking.' }, { status: 500 });
  }
}
