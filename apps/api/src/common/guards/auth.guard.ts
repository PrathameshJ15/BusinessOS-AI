import crypto from 'node:crypto';
import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthSession } from '@businessos/auth';

const VALID_ROLES = new Set(['OWNER', 'MANAGER', 'STAFF']);

function base64UrlDecode(input: string): string {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function signJwtHs256(payload: Record<string, any>, secret: string, expiresInSeconds = 86400): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + expiresInSeconds,
    })
  );
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${body}`)
    .digest();
  return `${header}.${body}.${base64UrlEncode(sig)}`;
}

export function verifyJwtHs256(token: string, secret: string): Record<string, any> | null {
  if (!token || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  try {
    const header = JSON.parse(base64UrlDecode(headerB64));
    if (header?.alg !== 'HS256') return null;

    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', secret).update(`${headerB64}.${payloadB64}`).digest()
    );

    const actualBuf = Buffer.from(sigB64, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(payloadB64));
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp === 'number' && payload.exp < now) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers?.authorization || request.headers?.Authorization;

    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication token missing.');
    }

    const token = authHeader.substring(7).trim();
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      throw new UnauthorizedException('Server JWT secret is not configured.');
    }

    const payload = verifyJwtHs256(token, secret);
    if (!payload) {
      throw new UnauthorizedException('Authentication token invalid or expired.');
    }

    const userId = payload.userId || payload.sub;
    const organizationId = payload.organizationId;
    const userEmail = payload.userEmail || payload.email;
    const role = payload.role;

    if (!userId || !organizationId || !userEmail || !VALID_ROLES.has(role)) {
      throw new UnauthorizedException('Authentication token missing required tenant claims.');
    }

    const session: AuthSession = {
      userId,
      userName: payload.userName || payload.name || userEmail.split('@')[0],
      userEmail,
      organizationId,
      organizationName: payload.organizationName || 'Workspace',
      role,
    };

    request.user = session;
    return true;
  }
}
