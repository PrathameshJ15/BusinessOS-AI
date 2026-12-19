import crypto from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthSession, ROLE_PERMISSIONS } from '@businessos/auth';
import { dbRepository, prisma } from '@businessos/database';
import { signJwtHs256 } from '../common/guards/auth.guard';

function verifyScryptPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!password || !storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hashHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

@Injectable()
export class AuthService {
  async getMe(session: AuthSession) {
    const org = dbRepository.getOrganization(session.organizationId);
    const profile = dbRepository.getBusinessProfile(session.organizationId);

    return {
      user: {
        id: session.userId,
        name: session.userName,
        email: session.userEmail,
      },
      organization: {
        id: session.organizationId,
        name: session.organizationName,
        plan: org?.plan || 'PRO',
        currency: org?.currency || 'INR',
        timezone: org?.timezone || 'Asia/Kolkata',
      },
      profile,
      role: session.role,
      permissions: ROLE_PERMISSIONS[session.role] || [],
    };
  }

  async login(email: string, password: string) {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new UnauthorizedException('Server JWT secret is not configured.');
    }

    const normalizedEmail = (email || '').toLowerCase().trim();
    if (!normalizedEmail || !password) {
      throw new UnauthorizedException('Email and password are required.');
    }

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        memberships: {
          include: { organization: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!user?.passwordHash || !verifyScryptPassword(password, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    const membership = user.memberships[0];
    if (!membership) {
      throw new UnauthorizedException('User does not belong to any workspace organization.');
    }

    const session: AuthSession = {
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      organizationId: membership.organizationId,
      organizationName: membership.organization.name,
      role: membership.role,
    };

    const token = signJwtHs256(session, secret);
    return { token, session };
  }
}
