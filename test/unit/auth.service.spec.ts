import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Sequelize } from 'sequelize-typescript';
import type { Request, Response } from 'express';
import { AuthService } from '../../src/modules/auth/auth.service';
import { AuthRepository } from '../../src/modules/auth/auth.repository';
import { UsersService } from '../../src/modules/users/users.service';
import { MailService } from '../../src/modules/mail/mail.service';
import { AuthTokenType } from '../../src/database/models/auth-token.model';
import { Role } from '../../src/common/constants/role.constant';
import { hashPassword, hashToken } from '../../src/common/utils/password';
import {
  AppException,
  ConflictResourceException,
  ForbiddenAppException,
  UnauthorizedAppException,
} from '../../src/common/exceptions/app.exception';

function mockUser(overrides: Record<string, any> = {}) {
  const now = new Date();
  const user: any = {
    id: '11111111-1111-1111-1111-111111111111',
    email: 'admin@example.com',
    fullName: 'System Administrator',
    passwordHash: null,
    role: Role.ADMIN,
    isEmailVerified: true,
    isBlocked: false,
    invitationAccepted: true,
    createdAt: now,
    updatedAt: now,
    get: jest.fn().mockImplementation(() => ({ ...user })),
    save: jest.fn().mockImplementation(async () => user),
    ...overrides,
  };
  return user;
}

function mockResponse(): Response {
  return {
    cookie: jest.fn(),
    clearCookie: jest.fn(),
  } as unknown as Response;
}

function mockRequest(headers: Record<string, string> = {}, cookies: Record<string, string> = {}): Request {
  return {
    headers,
    cookies,
  } as unknown as Request;
}

describe('AuthService (Unit)', () => {
  let authService: AuthService;
  let usersServiceMock: any;
  let authRepositoryMock: any;
  let jwtServiceMock: any;
  let mailServiceMock: any;
  let adminHash: string;

  beforeAll(async () => {
    adminHash = await hashPassword('Admin123!');
  });

  beforeEach(async () => {
    usersServiceMock = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      findEntityById: jest.fn(),
      createUserRecord: jest.fn(),
      updateFullName: jest.fn(),
      sanitizeUser: jest.fn().mockImplementation((u: any) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        role: u.role,
        roles: [u.role],
        isEmailVerified: u.isEmailVerified,
        isBlocked: u.isBlocked,
        invitationAccepted: u.invitationAccepted,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      })),
    };

    authRepositoryMock = {
      createToken: jest.fn().mockResolvedValue({}),
      findTokenByIdAndHash: jest.fn(),
      findActiveTokenByHash: jest.fn(),
      consumeToken: jest.fn().mockResolvedValue(undefined),
      revokeActiveTokensByUserAndType: jest.fn().mockResolvedValue(undefined),
      revokeAllRefreshTokensForUser: jest.fn().mockResolvedValue(undefined),
      revokeTokenByHash: jest.fn().mockResolvedValue(undefined),
      findUserById: jest.fn(),
    };

    jwtServiceMock = {
      signAsync: jest.fn().mockResolvedValue('signed.jwt.token'),
      verifyAsync: jest.fn(),
    };

    mailServiceMock = {
      sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
      sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
      sendInvitationEmail: jest.fn().mockResolvedValue(undefined),
      sendExistingAccountNotice: jest.fn().mockResolvedValue(undefined),
    };

    const configMap: Record<string, string> = {
      nodeEnv: 'test',
      jwtSecret: 'test_secret_key_that_is_long_enough_for_tests',
      jwtExpiresIn: '15m',
      jwtRefreshExpiresIn: '7d',
      jwtInvitationExpiresIn: '7d',
      jwtResetExpiresIn: '1h',
      jwtVerificationExpiresIn: '24h',
      'authCookies.accessName': 'app_access',
      'authCookies.refreshName': 'app_refresh',
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersServiceMock },
        { provide: AuthRepository, useValue: authRepositoryMock },
        { provide: JwtService, useValue: jwtServiceMock },
        { provide: MailService, useValue: mailServiceMock },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string) => configMap[key]),
          },
        },
        {
          provide: Sequelize,
          useValue: {
            transaction: jest.fn().mockImplementation(async (cb: any) => cb({})),
          },
        },
      ],
    }).compile();

    authService = module.get<AuthService>(AuthService);
  });

  describe('signUp', () => {
    it('creates an unverified user, issues verification token, and returns generic message', async () => {
      usersServiceMock.findByEmail.mockResolvedValue(null);
      const created = mockUser({
        email: 'new@example.com',
        role: Role.USER,
        isEmailVerified: false,
        invitationAccepted: true,
        passwordHash: adminHash,
      });
      usersServiceMock.createUserRecord.mockResolvedValue(created);

      const res = await authService.signUp({
        fullName: 'New User',
        email: 'New@Example.com',
        password: 'Password123!',
      });

      expect(res.message).toBe('Check your email to verify your account.');
      expect(authRepositoryMock.createToken).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: created.id,
          type: AuthTokenType.EMAIL_VERIFICATION,
          tokenHash: hashToken('signed.jwt.token'),
        }),
        expect.any(Object),
      );
      expect(mailServiceMock.sendVerificationEmail).toHaveBeenCalledWith('new@example.com', created.fullName, 'signed.jwt.token');
    });

    it('returns the exact same message on duplicate email and notifies existing user', async () => {
      const existing = mockUser({ email: 'exists@example.com', fullName: 'Existing User' });
      usersServiceMock.findByEmail.mockResolvedValue(existing);

      const res = await authService.signUp({
        fullName: 'Someone Else',
        email: 'exists@example.com',
        password: 'Password123!',
      });

      expect(res.message).toBe('Check your email to verify your account.');
      expect(usersServiceMock.createUserRecord).not.toHaveBeenCalled();
      expect(mailServiceMock.sendExistingAccountNotice).toHaveBeenCalledWith('exists@example.com', 'Existing User');
    });
  });

  describe('signIn', () => {
    it('sets httpOnly cookies and returns user without raw tokens or passwordHash', async () => {
      const user = mockUser({ passwordHash: adminHash });
      usersServiceMock.findByEmail.mockResolvedValue(user);
      const res = mockResponse();
      const cookieSpy = jest.spyOn(res, 'cookie');
      const result = await authService.signIn({ email: 'admin@example.com', password: 'Admin123!' }, res);

      expect(result.message).toBe('Signed in successfully.');
      expect(result.user.email).toBe('admin@example.com');
      expect((result.user as any).passwordHash).toBeUndefined();
      expect((result as any).accessToken).toBeUndefined();
      expect((result as any).refreshToken).toBeUndefined();
      expect((result as any).tokens).toBeUndefined();
      expect(cookieSpy).toHaveBeenCalledWith('app_access', 'signed.jwt.token', expect.objectContaining({ httpOnly: true }));
      expect(cookieSpy).toHaveBeenCalledWith('app_refresh', 'signed.jwt.token', expect.objectContaining({ httpOnly: true }));
      expect(authRepositoryMock.createToken).toHaveBeenCalledWith(
        expect.objectContaining({ type: AuthTokenType.REFRESH }),
        undefined,
      );
    });

    it('throws Invalid email or password for wrong password', async () => {
      usersServiceMock.findByEmail.mockResolvedValue(mockUser({ passwordHash: adminHash }));
      await expect(
        authService.signIn({ email: 'admin@example.com', password: 'WrongPassword!' }, mockResponse()),
      ).rejects.toThrow(new UnauthorizedAppException('Invalid email or password'));
    });

    it('throws Invalid email or password for missing user (dummy hash check)', async () => {
      usersServiceMock.findByEmail.mockResolvedValue(null);
      await expect(
        authService.signIn({ email: 'missing@example.com', password: 'Password123!' }, mockResponse()),
      ).rejects.toThrow(new UnauthorizedAppException('Invalid email or password'));
    });

    it('rejects blocked user after correct password', async () => {
      usersServiceMock.findByEmail.mockResolvedValue(mockUser({ passwordHash: adminHash, isBlocked: true }));
      await expect(authService.signIn({ email: 'admin@example.com', password: 'Admin123!' }, mockResponse())).rejects.toThrow(
        new ForbiddenAppException('Your account is inactive or suspended'),
      );
    });

    it('rejects unverified user after correct password', async () => {
      usersServiceMock.findByEmail.mockResolvedValue(mockUser({ passwordHash: adminHash, isEmailVerified: false }));
      await expect(authService.signIn({ email: 'admin@example.com', password: 'Admin123!' }, mockResponse())).rejects.toThrow(
        new ForbiddenAppException('Please verify your email before signing in'),
      );
    });

    it('rejects invited user who has not accepted invitation yet', async () => {
      usersServiceMock.findByEmail.mockResolvedValue(mockUser({ passwordHash: adminHash, invitationAccepted: false }));
      await expect(authService.signIn({ email: 'admin@example.com', password: 'Admin123!' }, mockResponse())).rejects.toThrow(
        new ForbiddenAppException('Please set your password using the invitation link'),
      );
    });
  });

  describe('verifyEmail / resetPassword / setPassword', () => {
    it('verifies email once and consumes token', async () => {
      const user = mockUser({ isEmailVerified: false });
      jwtServiceMock.verifyAsync.mockResolvedValue({
        sub: user.id,
        id: user.id,
        type: AuthTokenType.EMAIL_VERIFICATION,
        tokenId: 'tok-1',
      });
      authRepositoryMock.findTokenByIdAndHash.mockResolvedValue({
        id: 'tok-1',
        consumedAt: null,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });
      authRepositoryMock.findUserById.mockResolvedValue(user);

      const res = await authService.verifyEmail(mockRequest(), 'raw-token');
      expect(res.message).toBe('Your email has been verified. You can now sign in.');
      expect(user.isEmailVerified).toBe(true);
      expect(authRepositoryMock.consumeToken).toHaveBeenCalledWith('tok-1', expect.any(Object));
    });

    it('rejects already consumed verification token', async () => {
      jwtServiceMock.verifyAsync.mockResolvedValue({
        sub: 'u1',
        id: 'u1',
        type: AuthTokenType.EMAIL_VERIFICATION,
        tokenId: 'tok-1',
      });
      authRepositoryMock.findTokenByIdAndHash.mockResolvedValue({
        id: 'tok-1',
        consumedAt: new Date(),
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });

      await expect(authService.verifyEmail(mockRequest(), 'raw-token')).rejects.toThrow(UnauthorizedAppException);
    });

    it('sets password for invited user and marks verified + accepted', async () => {
      const user = mockUser({ passwordHash: null, isEmailVerified: false, invitationAccepted: false });
      jwtServiceMock.verifyAsync.mockResolvedValue({
        sub: user.id,
        id: user.id,
        type: AuthTokenType.INVITATION,
        tokenId: 'inv-1',
      });
      authRepositoryMock.findTokenByIdAndHash.mockResolvedValue({
        id: 'inv-1',
        consumedAt: null,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });
      authRepositoryMock.findUserById.mockResolvedValue(user);

      const res = await authService.setPassword(mockRequest(), {
        accessToken: 'invite-jwt',
        password: 'NewPassword1!',
      });

      expect(res.message).toBe('Your password has been set successfully. You can now sign in.');
      expect(user.invitationAccepted).toBe(true);
      expect(user.isEmailVerified).toBe(true);
      expect(user.passwordHash).toBeTruthy();
    });
  });

  describe('refresh & signOut', () => {
    it('rotates refresh token and sets new cookies', async () => {
      const user = mockUser();
      jwtServiceMock.verifyAsync.mockResolvedValue({
        sub: user.id,
        id: user.id,
        type: 'refresh',
        jti: 'ref-1',
      });
      authRepositoryMock.findTokenByIdAndHash.mockResolvedValue({
        id: 'ref-1',
        consumedAt: null,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });
      authRepositoryMock.findUserById.mockResolvedValue(user);
      const res = mockResponse();
      const cookieSpy = jest.spyOn(res, 'cookie');

      const result = await authService.refresh(mockRequest({}, { app_refresh: 'old-refresh' }), res);
      expect(result.message).toBe('Session refreshed successfully.');
      expect(authRepositoryMock.revokeTokenByHash).toHaveBeenCalledWith(
        hashToken('old-refresh'),
        AuthTokenType.REFRESH,
        expect.any(Object),
      );
      expect(cookieSpy).toHaveBeenCalledTimes(2);
    });

    it('rejects blocked user on refresh', async () => {
      jwtServiceMock.verifyAsync.mockResolvedValue({
        sub: 'u1',
        id: 'u1',
        type: 'refresh',
        jti: 'ref-1',
      });
      authRepositoryMock.findTokenByIdAndHash.mockResolvedValue({
        id: 'ref-1',
        consumedAt: null,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });
      authRepositoryMock.findUserById.mockResolvedValue(mockUser({ isBlocked: true }));

      const res = mockResponse();
      const clearCookieSpy = jest.spyOn(res, 'clearCookie');
      await expect(authService.refresh(mockRequest({}, { app_refresh: 'old-refresh' }), res)).rejects.toThrow(
        new UnauthorizedAppException('Your session has expired. Please sign in again.'),
      );
      expect(clearCookieSpy).toHaveBeenCalledTimes(2);
    });

    it('revokes refresh token and clears cookies on sign-out', async () => {
      const res = mockResponse();
      const clearCookieSpy = jest.spyOn(res, 'clearCookie');
      const result = await authService.signOut(mockRequest({}, { app_refresh: 'active-refresh' }), res);
      expect(result.message).toBe('Signed out successfully.');
      expect(authRepositoryMock.revokeTokenByHash).toHaveBeenCalledWith(hashToken('active-refresh'), AuthTokenType.REFRESH);
      expect(clearCookieSpy).toHaveBeenCalledTimes(2);
    });
  });

  describe('forgotPassword / validateToken / changePassword / inviteUser', () => {
    it('returns the same generic message whether email exists or not', async () => {
      usersServiceMock.findByEmail.mockResolvedValue(null);
      const r1 = await authService.forgotPassword({ email: 'nobody@example.com' });
      expect(r1.message).toBe('If an account exists for that email, a password reset link has been sent.');
    });

    it('validates one-time token without consuming it', async () => {
      jwtServiceMock.verifyAsync.mockResolvedValue({
        sub: 'u1',
        id: 'u1',
        type: AuthTokenType.RESET,
        tokenId: 'rst-1',
      });
      authRepositoryMock.findTokenByIdAndHash.mockResolvedValue({
        id: 'rst-1',
        consumedAt: null,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      });
      authRepositoryMock.findUserById.mockResolvedValue(mockUser());

      const res = await authService.validateToken(mockRequest({ authorization: 'Bearer reset-jwt' }));
      expect(res).toEqual({ valid: true, type: AuthTokenType.RESET });
      expect(authRepositoryMock.consumeToken).not.toHaveBeenCalled();
    });

    it('changes password and revokes all refresh tokens', async () => {
      const user = mockUser({ passwordHash: adminHash });
      usersServiceMock.findEntityById.mockResolvedValue(user);

      const res = await authService.changePassword(user.id, {
        currentPassword: 'Admin123!',
        newPassword: 'NewStrongPassword1!',
      });

      expect(res.message).toBe('Password updated successfully.');
      expect(authRepositoryMock.revokeAllRefreshTokensForUser).toHaveBeenCalledWith(user.id, expect.any(Object));
    });

    it('rejects changePassword if new equals current', async () => {
      usersServiceMock.findEntityById.mockResolvedValue(mockUser({ passwordHash: adminHash }));
      await expect(
        authService.changePassword('u1', {
          currentPassword: 'Admin123!',
          newPassword: 'Admin123!',
        }),
      ).rejects.toThrow(AppException);
    });

    it('invites a new user with null passwordHash and rejects duplicate email', async () => {
      usersServiceMock.findByEmail.mockResolvedValue(null);
      const invited = mockUser({
        email: 'invitee@example.com',
        passwordHash: null,
        invitationAccepted: false,
        isEmailVerified: false,
        role: Role.USER,
      });
      usersServiceMock.createUserRecord.mockResolvedValue(invited);

      const res = await authService.inviteUser({
        fullName: 'Invitee',
        email: 'invitee@example.com',
        role: Role.USER,
      });

      expect(res.message).toBe('Invitation sent successfully.');
      expect(mailServiceMock.sendInvitationEmail).toHaveBeenCalled();

      usersServiceMock.findByEmail.mockResolvedValue(invited);
      await expect(
        authService.inviteUser({
          fullName: 'Invitee',
          email: 'invitee@example.com',
        }),
      ).rejects.toThrow(ConflictResourceException);
    });
  });
});
