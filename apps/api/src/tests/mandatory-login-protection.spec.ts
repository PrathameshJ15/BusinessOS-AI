import { describe, it } from 'node:test';
import assert from 'node:assert';
import { UnauthorizedException } from '@nestjs/common';
import { AuthGuard, signJwtHs256, verifyJwtHs256 } from '../../dist/common/guards/auth.guard.js';
import { hasPermission } from '@businessos/auth';
import { dbRepository } from '@businessos/database';

const TEST_JWT_SECRET = 'unit-test-jwt-secret-key-2026-businessos';

describe('Mandatory Login, JWT AuthGuard & Tenant Isolation Test Suite', () => {
  describe('1. HS256 JWT Verification Utility', () => {
    it('should sign and verify a valid HS256 JWT with tenant claims', () => {
      const token = signJwtHs256(
        {
          userId: 'usr-1',
          userEmail: 'owner@businessos.com',
          userName: 'Owner',
          organizationId: 'org-lumina-101',
          role: 'OWNER',
        },
        TEST_JWT_SECRET,
        3600
      );

      const decoded = verifyJwtHs256(token, TEST_JWT_SECRET);
      assert.ok(decoded);
      assert.strictEqual(decoded.organizationId, 'org-lumina-101');
      assert.strictEqual(decoded.role, 'OWNER');
    });

    it('should reject a JWT signed with a wrong secret', () => {
      const token = signJwtHs256(
        { userId: 'usr-1', organizationId: 'org-lumina-101', userEmail: 'a@b.com', role: 'OWNER' },
        TEST_JWT_SECRET,
        3600
      );
      assert.strictEqual(verifyJwtHs256(token, 'wrong-secret'), null);
    });

    it('should reject an expired JWT', () => {
      const token = signJwtHs256(
        { userId: 'usr-1', organizationId: 'org-lumina-101', userEmail: 'a@b.com', role: 'OWNER' },
        TEST_JWT_SECRET,
        -10
      );
      assert.strictEqual(verifyJwtHs256(token, TEST_JWT_SECRET), null);
    });

    it('should reject arbitrary non-JWT Bearer tokens', () => {
      assert.strictEqual(verifyJwtHs256('mock_bearer_token', TEST_JWT_SECRET), null);
      assert.strictEqual(verifyJwtHs256('fake.jwt.token', TEST_JWT_SECRET), null);
    });
  });

  describe('2. NestJS AuthGuard Strict Verification', () => {
    const authGuard = new AuthGuard();
    process.env.JWT_SECRET = TEST_JWT_SECRET;

    it('should reject requests with no Authorization header', () => {
      const mockCtx = {
        switchToHttp: () => ({
          getRequest: () => ({ headers: {} }),
        }),
      };
      assert.throws(
        () => authGuard.canActivate(mockCtx as any),
        (err: any) => err instanceof UnauthorizedException
      );
    });

    it('should reject spoofed x-saarthi-user-email headers without a signed JWT', () => {
      const mockCtx = {
        switchToHttp: () => ({
          getRequest: () => ({ headers: { 'x-saarthi-user-email': 'owner@businessos.com' } }),
        }),
      };
      assert.throws(
        () => authGuard.canActivate(mockCtx as any),
        (err: any) => err instanceof UnauthorizedException
      );
    });

    it('should reject unsigned/forged Bearer tokens', () => {
      const mockCtx = {
        switchToHttp: () => ({
          getRequest: () => ({ headers: { authorization: 'Bearer test-token' } }),
        }),
      };
      assert.throws(
        () => authGuard.canActivate(mockCtx as any),
        (err: any) => err instanceof UnauthorizedException
      );
    });

    it('should reject a valid JWT missing required organizationId claim', () => {
      const incompleteToken = signJwtHs256(
        { userId: 'usr-1', userEmail: 'owner@businessos.com', role: 'OWNER' },
        TEST_JWT_SECRET,
        3600
      );
      const mockCtx = {
        switchToHttp: () => ({
          getRequest: () => ({ headers: { authorization: `Bearer ${incompleteToken}` } }),
        }),
      };
      assert.throws(
        () => authGuard.canActivate(mockCtx as any),
        (err: any) => err instanceof UnauthorizedException
      );
    });

    it('should attach verified session claims when a valid signed JWT is provided', () => {
      const token = signJwtHs256(
        {
          userId: 'usr-google-42',
          userName: 'Jane Founder',
          userEmail: 'jane@company.com',
          organizationId: 'org-tenant-42',
          organizationName: 'Jane Studio',
          role: 'MANAGER',
        },
        TEST_JWT_SECRET,
        3600
      );

      const mockReq = { headers: { authorization: `Bearer ${token}` }, user: null as any };
      const mockCtx = {
        switchToHttp: () => ({
          getRequest: () => mockReq,
        }),
      };

      const result = authGuard.canActivate(mockCtx as any);
      assert.strictEqual(result, true);
      assert.strictEqual(mockReq.user?.userId, 'usr-google-42');
      assert.strictEqual(mockReq.user?.organizationId, 'org-tenant-42');
      assert.strictEqual(mockReq.user?.role, 'MANAGER');
    });
  });

  describe('3. RBAC Matrix & Multi-Tenant Repository Isolation', () => {
    it('should enforce RBAC permissions matrix accurately', () => {
      assert.strictEqual(hasPermission('OWNER', 'settings:write'), true);
      assert.strictEqual(hasPermission('OWNER', 'org:billing'), true);
      assert.strictEqual(hasPermission('MANAGER', 'settings:write'), false);
      assert.strictEqual(hasPermission('MANAGER', 'org:billing'), false);
      assert.strictEqual(hasPermission('STAFF', 'customers:write'), false);
      assert.strictEqual(hasPermission('STAFF', 'bookings:read'), true);
    });

    it('should isolate customer records between organizations', () => {
      const orgACustomers = dbRepository.getCustomers('org-lumina-101');
      const orgBCustomers = dbRepository.getCustomers('org-competitor-999');
      assert.strictEqual(orgBCustomers.length, 0);
      assert.ok(orgACustomers.every((c) => c.organizationId === 'org-lumina-101'));
    });

    it('should reject cross-tenant lead stage mutations', () => {
      const orgALeads = dbRepository.getLeads('org-lumina-101');
      assert.ok(orgALeads.length > 0);
      const targetLeadId = orgALeads[0].id;
      const crossTenantResult = dbRepository.updateLeadStage('org-attacker-999', targetLeadId, 'LOST');
      assert.strictEqual(crossTenantResult, null);
    });

    it('should reject cross-tenant review reply mutations', () => {
      const orgAReviews = dbRepository.getReviews('org-lumina-101');
      assert.ok(orgAReviews.length > 0);
      const targetReviewId = orgAReviews[0].id;
      const crossTenantResult = dbRepository.replyToReview('org-attacker-999', targetReviewId, 'Hijacked reply');
      assert.strictEqual(crossTenantResult, null);
    });
  });
});
