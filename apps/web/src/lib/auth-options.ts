import crypto from 'node:crypto';
import { NextAuthOptions } from 'next-auth';
import GoogleProvider from 'next-auth/providers/google';
import CredentialsProvider from 'next-auth/providers/credentials';
import { prisma } from './prisma';
import { verifyPassword } from './password';
import { ROLE_PERMISSIONS } from '@businessos/auth';
import { MOCK_AUTH_USERS, MockAuthUser } from './mock-users';

export { MOCK_AUTH_USERS };
export type { MockAuthUser };

const DEMO_WORKSPACE_EMAILS = new Set([
  'prathamesh@test.com',
  'krushna@test.com',
  'admin@test.com',
  'ananya@luminaluxe.com',
  'owner@businessos.com',
  'manager@businessos.com',
  'staff@businessos.com',
  'admin@businessos.com',
]);

function isDemoAuthEnabled(): boolean {
  return process.env.NODE_ENV !== 'production' || process.env.ENABLE_DEMO_AUTH === 'true';
}

function isGoogleAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
    process.env.GOOGLE_CLIENT_SECRET &&
    !process.env.GOOGLE_CLIENT_ID.includes('placeholder') &&
    !process.env.GOOGLE_CLIENT_SECRET.includes('placeholder')
  );
}

function generateUniqueSlug(base: string): string {
  const clean = base
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'workspace';
  return `${clean}-${crypto.randomBytes(4).toString('hex')}`;
}

async function ensureUserHasOrganization(userId: string, name: string, email: string) {
  const existingMembership = await prisma.membership.findFirst({
    where: { userId },
    include: { organization: true },
  });

  if (existingMembership) {
    return existingMembership;
  }

  const normalizedEmail = email.toLowerCase().trim();
  const matchedMock = MOCK_AUTH_USERS.find((u) => u.email.toLowerCase() === normalizedEmail);
  const isKnownDemo = isDemoAuthEnabled() && (Boolean(matchedMock) || DEMO_WORKSPACE_EMAILS.has(normalizedEmail));

  if (isKnownDemo) {
    const demoOrg = await prisma.organization.findUnique({ where: { id: 'org-lumina-101' } });
    if (demoOrg) {
      const targetRole = matchedMock?.role || 'OWNER';
      return prisma.membership.create({
        data: {
          userId,
          organizationId: demoOrg.id,
          role: targetRole,
          permissions: ROLE_PERMISSIONS[targetRole] || ROLE_PERMISSIONS.OWNER,
        },
        include: { organization: true },
      });
    }
  }

  // Brand-new real user (Google OAuth or Credentials): always provision an isolated workspace
  const slug = generateUniqueSlug(name);
  const org = await prisma.organization.create({
    data: {
      name: `${name}'s Workspace`,
      slug,
      plan: 'PRO',
      status: 'ACTIVE',
      currency: 'INR',
      timezone: 'Asia/Kolkata',
      memberships: {
        create: {
          userId,
          role: 'OWNER',
          permissions: ROLE_PERMISSIONS.OWNER,
        },
      },
      profile: {
        create: {
          businessType: 'GENERAL',
          tagline: `${name}'s Workspace`,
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
    include: {
      memberships: {
        where: { userId },
        include: { organization: true },
      },
    },
  });

  return org.memberships[0];
}

const providers: NextAuthOptions['providers'] = [];

if (isGoogleAuthConfigured()) {
  providers.push(
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          prompt: 'select_account',
          access_type: 'offline',
          response_type: 'code',
        },
      },
    })
  );
}

providers.push(
  CredentialsProvider({
    id: 'credentials',
    name: 'Email & Password',
    credentials: {
      username: { label: 'Username or Email', type: 'text' },
      password: { label: 'Password', type: 'password' },
    },
    async authorize(credentials) {
      if (!credentials?.username || !credentials?.password) {
        throw new Error('Please enter both email/username and password.');
      }

      const inputUser = credentials.username.toLowerCase().trim();
      const inputPass = credentials.password;

      // 1. Check real database user with hashed password first
      try {
        const dbUser = await prisma.user.findUnique({
          where: { email: inputUser },
          include: { memberships: { include: { organization: true } } },
        });

        if (dbUser?.passwordHash) {
          if (!verifyPassword(inputPass, dbUser.passwordHash)) {
            throw new Error('Invalid password. Please check your credentials.');
          }
          return {
            id: dbUser.id,
            name: dbUser.name,
            email: dbUser.email,
            image: dbUser.image || dbUser.avatarUrl,
          };
        }

        // If user exists in DB without passwordHash (e.g. Google OAuth account), disallow demo fallback override
        if (dbUser && !isDemoAuthEnabled()) {
          throw new Error('This account uses Google Sign-In. Please continue with Google.');
        }
      } catch (err: any) {
        if (
          err?.message === 'Invalid password. Please check your credentials.' ||
          err?.message === 'This account uses Google Sign-In. Please continue with Google.'
        ) {
          throw err;
        }
        console.error('[Credentials authorize] Database lookup error:', err);
        if (!isDemoAuthEnabled()) {
          throw new Error('Authentication service temporarily unavailable.');
        }
      }

      // 2. Local development demo accounts only
      if (isDemoAuthEnabled()) {
        const matched = MOCK_AUTH_USERS.find(
          (u) => u.username.toLowerCase() === inputUser || u.email.toLowerCase() === inputUser
        );

        if (matched) {
          if (matched.password !== inputPass) {
            throw new Error('Invalid password. Please check your credentials.');
          }

          let dbUserId = matched.id;
          try {
            const dbUser = await prisma.user.findUnique({ where: { email: matched.email } });
            if (dbUser) {
              dbUserId = dbUser.id;
            }
          } catch {
            // Dev fallback when DB is unreachable
          }

          return {
            id: dbUserId,
            name: matched.name,
            email: matched.email,
            image: matched.avatarUrl,
          };
        }
      }

      throw new Error('Invalid email or password. If you signed up with Google, please use Google Sign-In.');
    },
  })
);

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,
  session: {
    strategy: 'jwt',
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  pages: {
    signIn: '/login',
    error: '/login',
  },
  providers,
  callbacks: {
    async signIn({ user, account, profile }) {
      const email = user?.email?.toLowerCase().trim();
      if (!email) return false;

      // Require verified email for Google OAuth sign-in
      if (account?.provider === 'google' && profile && 'email_verified' in profile) {
        if (!profile.email_verified) {
          return false;
        }
      }

      try {
        const matchedMock = isDemoAuthEnabled()
          ? MOCK_AUTH_USERS.find((u) => u.email.toLowerCase() === email)
          : undefined;

        let dbUser = await prisma.user.findUnique({
          where: { email },
          include: { memberships: true },
        });

        if (!dbUser) {
          const displayName = user.name || matchedMock?.name || email.split('@')[0];
          const formattedName = displayName.charAt(0).toUpperCase() + displayName.slice(1);
          const isKnownDemo = Boolean(matchedMock) || (isDemoAuthEnabled() && DEMO_WORKSPACE_EMAILS.has(email));

          dbUser = await prisma.user.create({
            data: {
              email,
              name: formattedName,
              image: user.image || matchedMock?.avatarUrl || null,
              avatarUrl: user.image || matchedMock?.avatarUrl || null,
              onboardingCompleted: isKnownDemo,
            },
            include: { memberships: true },
          });
        } else if (account?.provider === 'google' && user.image && !dbUser.image) {
          dbUser = await prisma.user.update({
            where: { id: dbUser.id },
            data: { image: user.image, avatarUrl: dbUser.avatarUrl || user.image },
            include: { memberships: true },
          });
        }

        await ensureUserHasOrganization(dbUser.id, dbUser.name, email);
        return true;
      } catch (err) {
        console.error('[NextAuth signIn] Database sync failed:', err);
        return false;
      }
    },

    async jwt({ token, user }) {
      const email = (user?.email || token.email || '').toLowerCase().trim();
      if (!email) return token;

      // On initial sign-in or whenever Prisma userId/org binding is missing, resolve from DB
      if (user || !token.userId || !token.organizationId) {
        try {
          const dbUser = await prisma.user.findUnique({
            where: { email },
            include: {
              memberships: {
                include: { organization: true },
                orderBy: { createdAt: 'asc' },
              },
            },
          });

          if (dbUser) {
            const membership =
              dbUser.memberships[0] || (await ensureUserHasOrganization(dbUser.id, dbUser.name, email));

            token.userId = dbUser.id;
            token.id = dbUser.id;
            token.email = dbUser.email;
            token.name = dbUser.name;
            token.picture = dbUser.image || dbUser.avatarUrl || user?.image || token.picture;
            token.organizationId = membership.organizationId;
            token.organizationName = membership.organization?.name || 'Workspace';
            token.role = membership.role;
            token.onboardingCompleted = dbUser.onboardingCompleted;
          }
        } catch (err) {
          console.error('[NextAuth jwt] Failed to resolve user membership:', err);
        }
      }

      return token;
    },

    async session({ session, token }) {
      if (session.user) {
        const sUser = session.user as any;
        sUser.id = token.userId || token.id || token.sub;
        sUser.organizationId = token.organizationId;
        sUser.organizationName = token.organizationName;
        sUser.role = token.role || 'OWNER';
        sUser.onboardingCompleted = Boolean(token.onboardingCompleted);
      }
      return session;
    },
  },
};
