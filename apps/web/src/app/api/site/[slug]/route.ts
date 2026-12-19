import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { parseStoredBlocks } from '@/lib/website-storage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// ─── GET /api/site/[slug] — Public website data resolver ──────────────────────

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> | { slug: string } }
) {
  try {
    const resolvedParams = await Promise.resolve(context.params);
    const slug = resolvedParams?.slug;
    if (!slug) {
      return NextResponse.json({ error: 'Subdomain slug is required.' }, { status: 400 });
    }

    const cleanSlug = slug.toLowerCase().trim();

    const site = await prisma.website.findFirst({
      where: {
        subdomain: cleanSlug,
        isPublished: true,
      },
    });

    if (!site) {
      return NextResponse.json({ error: 'Published website not found.' }, { status: 404 });
    }

    const org = await prisma.organization.findUnique({
      where: { id: site.organizationId },
      include: {
        profile: true,
        services: {
          where: { isActive: true },
          take: 6,
        },
        whatsappSettings: true,
      },
    });

    const parsedBlocks = parseStoredBlocks(site.fontFamily);
    const cleanFont = (site.fontFamily || 'Inter').split(':::')[0] || 'Inter';

    const whatsappSettings =
      org?.whatsappSettings && org.whatsappSettings.isEnabled
        ? {
            phoneNumber: org.whatsappSettings.phoneNumber,
            ctaLabel: org.whatsappSettings.defaultCtaLabel || 'Chat on WhatsApp',
            visitorMessage:
              org.whatsappSettings.visitorMessage ||
              'Hi! I visited your website and would like to know more about your services.',
          }
        : null;

    return NextResponse.json({
      site: {
        id: site.id,
        subdomain: site.subdomain,
        domainName: site.domainName,
        businessName: org?.name || site.subdomain,
        tagline: org?.profile?.tagline || '',
        phone: org?.profile?.phone || '',
        email: org?.profile?.email || '',
        address: org?.profile?.address || '',
        themeColor: site.themeColor || '#0F172A',
        fontFamily: cleanFont,
        isPublished: site.isPublished,
        blocks: parsedBlocks,
        services: org?.services || [],
        whatsappSettings,
      },
    });
  } catch (error) {
    console.error('[GET /api/site/[slug]] Error:', error);
    return NextResponse.json({ error: 'Failed to resolve site details.' }, { status: 500 });
  }
}

// ─── POST /api/site/[slug] — Public website lead capture form submission ───────

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> | { slug: string } }
) {
  try {
    const resolvedParams = await Promise.resolve(context.params);
    const slug = resolvedParams?.slug;
    if (!slug) {
      return NextResponse.json({ error: 'Subdomain slug is required.' }, { status: 400 });
    }

    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: 'Invalid JSON payload.' }, { status: 400 });
    }

    if (!body.name || typeof body.name !== 'string' || !body.name.trim()) {
      return NextResponse.json({ error: 'Name is required.' }, { status: 400 });
    }

    if (!body.phone && !body.email) {
      return NextResponse.json({ error: 'Either email or phone is required.' }, { status: 400 });
    }

    const cleanSlug = slug.toLowerCase().trim();

    const site = await prisma.website.findFirst({
      where: { subdomain: cleanSlug, isPublished: true },
    });

    if (!site) {
      return NextResponse.json({ error: 'Website not found.' }, { status: 404 });
    }

    const lead = await prisma.lead.create({
      data: {
        organizationId: site.organizationId,
        name: body.name.trim(),
        email: body.email?.trim() || '',
        phone: body.phone?.trim() || '',
        source: 'WEBSITE',
        stage: 'NEW',
        estimatedValue: body.servicePrice ? Number(body.servicePrice) : 0,
        notes: body.message?.trim() || `Inbound website inquiry via /site/${site.subdomain}`,
      },
    });

    return NextResponse.json({
      success: true,
      message: 'Inquiry received. The business team will get in touch shortly.',
      leadId: lead.id,
    });
  } catch (error) {
    console.error('[POST /api/site/[slug]] Error:', error);
    return NextResponse.json({ error: 'Failed to process lead inquiry.' }, { status: 500 });
  }
}
