import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireServerUser, isUnauthorizedError } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { createRazorpayOrder, getRazorpayConfig } from '@/lib/razorpay';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// ─── POST /api/billing/create-order — Razorpay Order Creation ─────────────────

export async function POST(request: NextRequest) {
  try {
    const user = await requireServerUser();

    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
    }

    const amount = Number(body.amount);
    if (!amount || isNaN(amount) || amount <= 0) {
      return NextResponse.json({ error: 'Valid payment amount is required.' }, { status: 400 });
    }

    const plan = body.plan || 'PRO';
    const customerName = body.customerName || user.name || 'Business Owner';
    const customerEmail = body.customerEmail || user.email;
    const invoiceNumber =
      body.invoiceNumber ||
      `INV-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const razorpayOrder = await createRazorpayOrder({
      amount,
      currency: 'INR',
      receipt: `rcpt_${invoiceNumber.replace(/[^a-zA-Z0-9]/g, '')}`,
      notes: {
        organizationId: user.organizationId,
        userEmail: user.email,
        plan,
      },
    });

    const tax = Math.round(amount * 0.18);
    const total = amount + tax;

    const invoice = await prisma.invoice.create({
      data: {
        organizationId: user.organizationId,
        invoiceNumber,
        customerName,
        customerEmail,
        amount,
        tax,
        total,
        currency: 'INR',
        status: 'UNPAID',
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        razorpayOrderId: razorpayOrder.id,
      },
    });

    const config = getRazorpayConfig();

    return NextResponse.json({
      success: true,
      orderId: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      keyId: razorpayOrder.key_id,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      mode: config.mode,
    });
  } catch (error) {
    if (isUnauthorizedError(error)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    console.error('[POST /api/billing/create-order] Error:', error);
    return NextResponse.json({ error: 'Failed to create billing order.' }, { status: 500 });
  }
}
