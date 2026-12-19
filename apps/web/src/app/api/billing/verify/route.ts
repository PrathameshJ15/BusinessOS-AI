import { NextRequest, NextResponse } from 'next/server';
import { requireServerUser, isUnauthorizedError } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { verifyPaymentSignature } from '@/lib/razorpay';
import { Plan } from '@businessos/database';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// ─── POST /api/billing/verify — Razorpay Payment Verification & Activation ────

export async function POST(request: NextRequest) {
  try {
    const user = await requireServerUser();

    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
    }

    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      plan,
      invoiceId,
      bookingId,
      isSubscriptionPayment = false,
    } = body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { error: 'Missing required Razorpay payment verification parameters.' },
        { status: 400 }
      );
    }

    const isValid = verifyPaymentSignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    );

    if (!isValid) {
      return NextResponse.json(
        { error: 'Payment signature verification failed. Untrusted or tampered payload.' },
        { status: 400 }
      );
    }

    // Tenant-scoped invoice update
    let updatedInvoice = null;
    if (invoiceId) {
      updatedInvoice = await prisma.invoice.updateMany({
        where: {
          id: invoiceId,
          organizationId: user.organizationId,
        },
        data: {
          status: 'PAID',
          razorpayPaymentId: razorpay_payment_id,
        },
      });
    } else {
      updatedInvoice = await prisma.invoice.updateMany({
        where: {
          razorpayOrderId: razorpay_order_id,
          organizationId: user.organizationId,
        },
        data: {
          status: 'PAID',
          razorpayPaymentId: razorpay_payment_id,
        },
      });
    }

    // Tenant-scoped booking update
    if (bookingId) {
      await prisma.booking.updateMany({
        where: {
          id: bookingId,
          organizationId: user.organizationId,
        },
        data: {
          paymentStatus: 'PAID',
        },
      });
    }

    const planEnum = (plan && String(plan).toUpperCase() in Plan ? String(plan).toUpperCase() : 'PRO') as Plan;
    let updatedSubscription = null;
    if (isSubscriptionPayment && plan) {
      const planAmounts: Record<string, number> = {
        FREE: 0,
        STARTER: 999,
        PRO: 2999,
        ENTERPRISE: 7999,
      };
      const amount = planAmounts[planEnum] ?? 2999;

      updatedSubscription = await prisma.subscription.upsert({
        where: { organizationId: user.organizationId },
        update: {
          plan: planEnum,
          status: 'ACTIVE',
          amount,
          currency: 'INR',
          razorpaySubscriptionId: razorpay_payment_id,
        },
        create: {
          organizationId: user.organizationId,
          plan: planEnum,
          status: 'ACTIVE',
          amount,
          currency: 'INR',
          razorpaySubscriptionId: razorpay_payment_id,
        },
      });
    }

    return NextResponse.json({
      success: true,
      verified: true,
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id,
      plan: planEnum,
      status: 'ACTIVE',
      subscription: updatedSubscription,
      invoiceUpdated: Boolean(updatedInvoice && updatedInvoice.count > 0),
    });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[POST /api/billing/verify] Verification Error:', error);
    return NextResponse.json({ error: 'Payment verification failed.' }, { status: 500 });
  }
}
