import { getServerSession } from 'next-auth';
import { authOptions } from './auth-options';
import { prisma } from './prisma';
import { ROLE_PERMISSIONS } from '@businessos/auth';

export interface ServerUser {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  avatarUrl?: string | null;
  organizationId: string;
  organizationName?: string;
  role: 'OWNER' | 'MANAGER' | 'STAFF';
  isGoogleAuth?: boolean;
  onboardingCompleted?: boolean;
}

export class UnauthorizedError extends Error {
  statusCode: number;
  constructor(message = 'Unauthorized. Authentication required before accessing this resource.') {
    super(message);
    this.name = 'UnauthorizedError';
    this.statusCode = 401;
  }
}

export interface GetServerUserOptions {
  requireAuth?: boolean;
}

async function resolveDbUserByEmail(email: string, sessionUser?: any): Promise<ServerUser> {
  const normalizedEmail = email.toLowerCase().trim();

  let user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      memberships: {
        include: { organization: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!user) {
    const displayName = sessionUser?.name || normalizedEmail.split('@')[0];
    const name = displayName.charAt(0).toUpperCase() + displayName.slice(1);
    user = await prisma.user.create({
      data: {
        email: normalizedEmail,
        name,
        image: sessionUser?.image || null,
        avatarUrl: sessionUser?.image || null,
      },
      include: {
        memberships: {
          include: { organization: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  let activeOrgId = user.memberships[0]?.organizationId || '';
  let activeRole: 'OWNER' | 'MANAGER' | 'STAFF' = (user.memberships[0]?.role as any) || 'OWNER';
  let orgName = user.memberships[0]?.organization?.name || 'Workspace';

  if (!activeOrgId) {
    const slug = `org-${user.id.slice(-8).toLowerCase()}-${Math.random().toString(36).slice(2, 7)}`;
    const newOrg = await prisma.organization.create({
      data: {
        name: `${user.name}'s Workspace`,
        slug,
        plan: 'PRO',
        status: 'ACTIVE',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        memberships: {
          create: {
            userId: user.id,
            role: 'OWNER',
            permissions: ROLE_PERMISSIONS.OWNER,
          },
        },
        profile: {
          create: {
            businessType: 'GENERAL',
            tagline: `${user.name}'s Workspace`,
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
            domainName: `${slug}.businessos.app`,
            subdomain: slug,
            isPublished: false,
          },
        },
      },
    });
    activeOrgId = newOrg.id;
    activeRole = 'OWNER';
    orgName = newOrg.name;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: user.image || user.avatarUrl || sessionUser?.image || null,
    avatarUrl: user.avatarUrl || user.image || sessionUser?.image || null,
    organizationId: activeOrgId,
    organizationName: orgName,
    role: activeRole,
    isGoogleAuth: Boolean(sessionUser),
    onboardingCompleted: user.onboardingCompleted,
  };
}

/**
 * Strictly requires a verified NextAuth server session (Google OAuth or Credentials JWT).
 * Ignores unsigned cookies and spoofable headers such as `x-saarthi-user-email`.
 */
export async function requireServerUser(): Promise<ServerUser> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    throw new UnauthorizedError('Unauthorized. Valid authentication session required.');
  }

  return resolveDbUserByEmail(session.user.email, session.user);
}

/**
 * Server-side user lookup. Always prefer `requireServerUser()` in protected API routes.
 */
export async function getServerUser(
  emailOverride?: string,
  options?: GetServerUserOptions
): Promise<ServerUser> {
  if (emailOverride) {
    return resolveDbUserByEmail(emailOverride);
  }

  const session = await getServerSession(authOptions);
  if (session?.user?.email) {
    return resolveDbUserByEmail(session.user.email, session.user);
  }

  if (options?.requireAuth !== false) {
    throw new UnauthorizedError('Unauthorized. Valid authentication session required.');
  }

  throw new UnauthorizedError('Unauthorized. No active session found.');
}

/**
 * Strictly enforces verified NextAuth session authentication for API route handlers.
 */
export async function getAuthenticatedServerUser(): Promise<ServerUser> {
  return requireServerUser();
}

export function isUnauthorizedError(error: unknown): boolean {
  return error instanceof UnauthorizedError || (error as any)?.statusCode === 401;
}
