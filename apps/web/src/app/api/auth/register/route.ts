import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { hashPassword } from '@/lib/password';
import { ROLE_PERMISSIONS } from '@businessos/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function buildUniqueSlug(businessName: string): string {
  const base = businessName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'workspace';
  return `${base}-${crypto.randomBytes(4).toString('hex')}`;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { name, email, password, businessName } = body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return NextResponse.json({ error: 'Please enter your full name.' }, { status: 400 });
    }

    if (!email || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }

    if (!password || typeof password !== 'string' || password.length < 8) {
      return NextResponse.json({ error: 'Password must be at least 8 characters.' }, { status: 400 });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const cleanName = name.trim().slice(0, 120);
    const cleanBusiness =
      businessName && typeof businessName === 'string' && businessName.trim()
        ? businessName.trim().slice(0, 120)
        : `${cleanName}'s Business`;

    // Prevent account takeover / duplicate registrations
    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      return NextResponse.json(
        { error: 'An account with this email already exists. Please sign in or continue with Google.' },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const orgSlug = buildUniqueSlug(cleanBusiness);

    const created = await prisma.$transaction(async (tx) => {
      const dbUser = await tx.user.create({
        data: {
          email: normalizedEmail,
          name: cleanName,
          passwordHash,
          onboardingCompleted: false,
        },
      });

      const org = await tx.organization.create({
        data: {
          name: cleanBusiness,
          slug: orgSlug,
          plan: 'PRO',
          status: 'ACTIVE',
          currency: 'INR',
          timezone: 'Asia/Kolkata',
          memberships: {
            create: {
              userId: dbUser.id,
              role: 'OWNER',
              permissions: ROLE_PERMISSIONS.OWNER,
            },
          },
          profile: {
            create: {
              businessType: 'GENERAL',
              tagline: cleanBusiness,
              description: '',
              phone: '',
              email: normalizedEmail,
              address: '',
              city: '',
              state: '',
              zipCode: '',
            },
          },
          websites: {
            create: {
              domainName: `${orgSlug}.businessos.app`,
              subdomain: orgSlug,
              isPublished: false,
            },
          },
        },
      });

      return { user: dbUser, organization: org };
    });

    return NextResponse.json(
      {
        success: true,
        user: {
          id: created.user.id,
          name: created.user.name,
          email: created.user.email,
          organizationId: created.organization.id,
          role: 'OWNER',
        },
        businessName: created.organization.name,
        message: 'Account created successfully.',
      },
      { status: 201 }
    );
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return NextResponse.json(
        { error: 'An account with this email already exists. Please sign in instead.' },
        { status: 409 }
      );
    }
    console.error('[POST /api/auth/register] Error:', error);
    return NextResponse.json(
      { error: 'Registration failed. Please try again.' },
      { status: 500 }
    );
  }
}
