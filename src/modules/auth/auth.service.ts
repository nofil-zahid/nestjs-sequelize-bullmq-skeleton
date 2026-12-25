import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Sequelize } from 'sequelize-typescript';
import type { Transaction } from 'sequelize';
import type { Request, Response } from 'express';
import { AuthTokenType } from '../../database/models/auth-token.model';
import type { User } from '../../database/models/user.model';
import { Role } from '../../common/constants/role.constant';
import {
  DUMMY_PASSWORD_HASH,
  comparePassword,
  generateTokenId,
  hashPassword,
  hashToken,
  normalizeEmail,
  parseDurationToMs,
} from '../../common/utils/password';
import {
  clearAuthCookies,
  extractBearerToken,
  extractOneTimeToken,
  extractRefreshToken,
  setAuthCookies,
  type AuthCookieOptions,
} from '../../common/utils/auth-cookies';
import {
  AppException,
  ConflictResourceException,
  ForbiddenAppException,
  UnauthorizedAppException,
} from '../../common/exceptions/app.exception';
import { UsersService } from '../users/users.service';
import { MailService } from '../mail/mail.service';
import { UserResponse } from '../users/types/user.interface';
import { AuthRepository } from './auth.repository';
import {
  ChangePasswordDto,
  EmailOnlyDto,
  InviteUserDto,
  SignInDto,
  SignUpDto,
  TokenPasswordDto,
  UpdateProfileDto,
} from './dto/auth.dto';
import {
  AccessJwtPayload,
  MessageResponse,
  OneTimeJwtPayload,
  RefreshJwtPayload,
  SessionResponse,
  ValidateTokenResponse,
} from './types/auth.interface';

const ONE_TIME_TYPES = new Set<string>([AuthTokenType.EMAIL_VERIFICATION, AuthTokenType.INVITATION, AuthTokenType.RESET]);

type OneTimeTokenType = Exclude<AuthTokenType, AuthTokenType.REFRESH>;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly authRepository: AuthRepository,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
    private readonly sequelize: Sequelize,
  ) {}

  async signUp(dto: SignUpDto): Promise<MessageResponse> {
    const email = normalizeEmail(dto.email);
    const existing = await this.usersService.findByEmail(email);

    if (existing) {
      // Do not reveal account existence; notify existing user asynchronously.
      this.sendInBackground('existing-account notice', () =>
        this.mailService.sendExistingAccountNotice(existing.email, existing.fullName),
      );
      return { message: 'Check your email to verify your account.' };
    }

    const passwordHash = await hashPassword(dto.password);
    const { user, token } = await this.runInTransaction(async (transaction) => {
      const created = await this.usersService.createUserRecord(
        {
          email,
          fullName: dto.fullName,
          passwordHash,
          role: Role.USER,
          isEmailVerified: false,
          isBlocked: false,
          invitationAccepted: true,
        },
        transaction,
      );
      const verificationToken = await this.issueOneTimeToken(created, AuthTokenType.EMAIL_VERIFICATION, transaction);
      return { user: created, token: verificationToken };
    });

    this.sendInBackground('verification email', () => this.mailService.sendVerificationEmail(user.email, user.fullName, token));

    return { message: 'Check your email to verify your account.' };
  }

  async verifyEmail(req: Request, bodyToken?: string): Promise<MessageResponse> {
    const rawToken = extractOneTimeToken(req, bodyToken);
    const { user, tokenRecord } = await this.verifyOneTimeToken(rawToken, AuthTokenType.EMAIL_VERIFICATION);

    await this.runInTransaction(async (transaction) => {
      user.isEmailVerified = true;
      await user.save({ transaction });
      await this.authRepository.consumeToken(tokenRecord.id, transaction);
      await this.authRepository.revokeActiveTokensByUserAndType(
        user.id,
        AuthTokenType.EMAIL_VERIFICATION,
        tokenRecord.id,
        transaction,
      );
    });

    return { message: 'Your email has been verified. You can now sign in.' };
  }

  async signIn(dto: SignInDto, res: Response): Promise<SessionResponse> {
    const email = normalizeEmail(dto.email);
    const user = await this.usersService.findByEmail(email, true);

    if (!user || !user.passwordHash) {
      await comparePassword(dto.password, DUMMY_PASSWORD_HASH);
      throw new UnauthorizedAppException('Invalid email or password');
    }

    const isPasswordValid = await comparePassword(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedAppException('Invalid email or password');
    }

    this.assertUserCanSignIn(user);

    const { accessToken, refreshToken, expiresIn } = await this.issueSessionTokens(user);
    setAuthCookies(res, accessToken, refreshToken, this.getCookieOptions());

    return {
      message: 'Signed in successfully.',
      user: this.usersService.sanitizeUser(user),
      expiresIn,
    };
  }

  async refresh(req: Request, res: Response, bodyToken?: string): Promise<SessionResponse> {
    const cookieOpts = this.getCookieOptions();
    const rawRefreshToken = extractRefreshToken(req, cookieOpts.refreshName, bodyToken);

    if (!rawRefreshToken) {
      clearAuthCookies(res, cookieOpts);
      throw new UnauthorizedAppException('Your session has expired. Please sign in again.');
    }

    try {
      const secret = this.getJwtSecret();
      const payload = await this.jwtService.verifyAsync<RefreshJwtPayload>(rawRefreshToken, { secret });

      if (payload.type !== 'refresh' || !payload.jti || !(payload.sub || payload.id)) {
        throw new Error('Invalid refresh token payload');
      }

      const tokenHash = hashToken(rawRefreshToken);
      const tokenRecord = await this.authRepository.findTokenByIdAndHash(payload.jti, tokenHash, AuthTokenType.REFRESH);

      if (!tokenRecord || tokenRecord.consumedAt || tokenRecord.revokedAt || tokenRecord.expiresAt <= new Date()) {
        throw new Error('Refresh token inactive');
      }

      const user = await this.authRepository.findUserById(payload.sub || payload.id);
      if (!user || user.isBlocked || !user.isEmailVerified || !user.invitationAccepted) {
        throw new Error('User not eligible for refresh');
      }

      const { accessToken, refreshToken, expiresIn } = await this.runInTransaction(async (transaction) => {
        await this.authRepository.revokeTokenByHash(tokenHash, AuthTokenType.REFRESH, transaction);
        return this.issueSessionTokens(user, transaction);
      });

      setAuthCookies(res, accessToken, refreshToken, cookieOpts);

      return {
        message: 'Session refreshed successfully.',
        user: this.usersService.sanitizeUser(user),
        expiresIn,
      };
    } catch {
      clearAuthCookies(res, cookieOpts);
      throw new UnauthorizedAppException('Your session has expired. Please sign in again.');
    }
  }

  async signOut(req: Request, res: Response, bodyToken?: string): Promise<MessageResponse> {
    const cookieOpts = this.getCookieOptions();
    const rawRefreshToken = extractRefreshToken(req, cookieOpts.refreshName, bodyToken);

    if (rawRefreshToken) {
      try {
        await this.authRepository.revokeTokenByHash(hashToken(rawRefreshToken), AuthTokenType.REFRESH);
      } catch (error) {
        this.logger.warn(`Failed to revoke refresh token on sign-out: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    clearAuthCookies(res, cookieOpts);
    return { message: 'Signed out successfully.' };
  }

  async forgotPassword(dto: EmailOnlyDto): Promise<MessageResponse> {
    const email = normalizeEmail(dto.email);
    try {
      const user = await this.usersService.findByEmail(email, true);
      if (user && !user.isBlocked && user.passwordHash !== null) {
        const token = await this.runInTransaction((transaction) =>
          this.issueOneTimeToken(user, AuthTokenType.RESET, transaction),
        );
        this.sendInBackground('password reset email', () =>
          this.mailService.sendPasswordResetEmail(user.email, user.fullName, token),
        );
      }
    } catch (error) {
      this.logger.error(`forgotPassword error for ${email}: ${error instanceof Error ? error.message : String(error)}`);
    }

    return { message: 'If an account exists for that email, a password reset link has been sent.' };
  }

  async resetPassword(req: Request, dto: TokenPasswordDto): Promise<MessageResponse> {
    const rawToken = extractOneTimeToken(req, dto.accessToken);
    const { user, tokenRecord } = await this.verifyOneTimeToken(rawToken, AuthTokenType.RESET);
    const passwordHash = await hashPassword(dto.password);

    await this.runInTransaction(async (transaction) => {
      user.passwordHash = passwordHash;
      await user.save({ transaction });
      await this.authRepository.consumeToken(tokenRecord.id, transaction);
      await this.authRepository.revokeActiveTokensByUserAndType(user.id, AuthTokenType.RESET, tokenRecord.id, transaction);
      await this.authRepository.revokeAllRefreshTokensForUser(user.id, transaction);
    });

    return { message: 'Your password has been reset successfully. You can now sign in.' };
  }

  async setPassword(req: Request, dto: TokenPasswordDto): Promise<MessageResponse> {
    const rawToken = extractOneTimeToken(req, dto.accessToken);
    const { user, tokenRecord } = await this.verifyOneTimeToken(rawToken, AuthTokenType.INVITATION);
    const passwordHash = await hashPassword(dto.password);

    await this.runInTransaction(async (transaction) => {
      user.passwordHash = passwordHash;
      user.invitationAccepted = true;
      user.isEmailVerified = true;
      await user.save({ transaction });
      await this.authRepository.consumeToken(tokenRecord.id, transaction);
      await this.authRepository.revokeActiveTokensByUserAndType(user.id, AuthTokenType.INVITATION, tokenRecord.id, transaction);
    });

    return { message: 'Your password has been set successfully. You can now sign in.' };
  }

  async resendVerification(dto: EmailOnlyDto): Promise<MessageResponse> {
    const email = normalizeEmail(dto.email);
    try {
      const user = await this.usersService.findByEmail(email, true);
      if (user && !user.isBlocked && !user.isEmailVerified && user.passwordHash !== null) {
        const token = await this.runInTransaction((transaction) =>
          this.issueOneTimeToken(user, AuthTokenType.EMAIL_VERIFICATION, transaction),
        );
        this.sendInBackground('verification email resend', () =>
          this.mailService.sendVerificationEmail(user.email, user.fullName, token),
        );
      }
    } catch (error) {
      this.logger.error(`resendVerification error for ${email}: ${error instanceof Error ? error.message : String(error)}`);
    }

    return { message: 'If an unverified account exists for that email, a verification link has been sent.' };
  }

  async resendInvite(dto: EmailOnlyDto): Promise<MessageResponse> {
    const email = normalizeEmail(dto.email);
    try {
      const user = await this.usersService.findByEmail(email);
      if (user && !user.isBlocked && !user.invitationAccepted) {
        const token = await this.runInTransaction((transaction) =>
          this.issueOneTimeToken(user, AuthTokenType.INVITATION, transaction),
        );
        this.sendInBackground('invitation email resend', () =>
          this.mailService.sendInvitationEmail(user.email, user.fullName, token),
        );
      }
    } catch (error) {
      this.logger.error(`resendInvite error for ${email}: ${error instanceof Error ? error.message : String(error)}`);
    }

    return { message: 'If an open invitation exists for that email, an invitation link has been sent.' };
  }

  async validateToken(req: Request): Promise<ValidateTokenResponse> {
    const rawToken = extractBearerToken(req);
    if (!rawToken) {
      throw new UnauthorizedAppException('Invalid or expired token');
    }

    try {
      const secret = this.getJwtSecret();
      const payload = await this.jwtService.verifyAsync<OneTimeJwtPayload>(rawToken, { secret });

      if (!payload.type || !ONE_TIME_TYPES.has(payload.type) || !payload.tokenId) {
        throw new Error('Invalid one-time token payload');
      }

      const tokenType = payload.type;
      await this.verifyOneTimeTokenRecord(rawToken, payload, tokenType);

      return {
        valid: true,
        type: tokenType,
      };
    } catch {
      throw new UnauthorizedAppException('Invalid or expired token');
    }
  }

  async getProfile(userId: string): Promise<UserResponse> {
    return this.usersService.findById(userId);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<{ message: string; user: UserResponse }> {
    const user = await this.usersService.updateFullName(userId, dto.fullName);
    return {
      message: 'Profile updated successfully.',
      user,
    };
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<MessageResponse> {
    const user = await this.usersService.findEntityById(userId, true);
    if (!user || !user.passwordHash) {
      throw new UnauthorizedAppException('Authentication required');
    }

    const isCurrentValid = await comparePassword(dto.currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      throw new UnauthorizedAppException('Current password is incorrect');
    }

    if (dto.newPassword === dto.currentPassword) {
      throw new AppException('New password must be different from your current password');
    }

    const newHash = await hashPassword(dto.newPassword);
    await this.runInTransaction(async (transaction) => {
      user.passwordHash = newHash;
      await user.save({ transaction });
      await this.authRepository.revokeAllRefreshTokensForUser(user.id, transaction);
    });

    return { message: 'Password updated successfully.' };
  }

  async inviteUser(dto: InviteUserDto): Promise<{ message: string; user: UserResponse }> {
    const email = normalizeEmail(dto.email);
    const existing = await this.usersService.findByEmail(email);
    if (existing) {
      throw new ConflictResourceException(`User with email '${email}' already exists`);
    }

    const { user, token } = await this.runInTransaction(async (transaction) => {
      const created = await this.usersService.createUserRecord(
        {
          email,
          fullName: dto.fullName,
          passwordHash: null,
          role: dto.role || Role.USER,
          isEmailVerified: false,
          isBlocked: false,
          invitationAccepted: false,
        },
        transaction,
      );
      const inviteToken = await this.issueOneTimeToken(created, AuthTokenType.INVITATION, transaction);
      return { user: created, token: inviteToken };
    });

    this.sendInBackground('invitation email', () => this.mailService.sendInvitationEmail(user.email, user.fullName, token));

    return {
      message: 'Invitation sent successfully.',
      user: this.usersService.sanitizeUser(user),
    };
  }

  private assertUserCanSignIn(user: User): void {
    if (user.isBlocked) {
      throw new ForbiddenAppException('Your account is inactive or suspended');
    }
    if (!user.invitationAccepted) {
      throw new ForbiddenAppException('Please set your password using the invitation link');
    }
    if (!user.isEmailVerified) {
      throw new ForbiddenAppException('Please verify your email before signing in');
    }
  }

  private async issueSessionTokens(
    user: User,
    transaction?: Transaction,
  ): Promise<{ accessToken: string; refreshToken: string; expiresIn: string }> {
    const secret = this.getJwtSecret();
    const accessExpiresIn = this.configService.get<string>('jwtExpiresIn') || '15m';
    const refreshExpiresIn = this.configService.get<string>('jwtRefreshExpiresIn') || '7d';
    const refreshExpiresMs = parseDurationToMs(refreshExpiresIn, 7 * 24 * 60 * 60 * 1000);
    const jti = generateTokenId();

    const accessPayload: AccessJwtPayload = {
      sub: user.id,
      id: user.id,
      email: user.email,
      role: user.role,
      roles: [user.role],
    };

    const refreshPayload: RefreshJwtPayload = {
      sub: user.id,
      id: user.id,
      type: 'refresh',
      jti,
    };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(accessPayload as any, { secret, expiresIn: accessExpiresIn as any }),
      this.jwtService.signAsync(refreshPayload as any, { secret, expiresIn: refreshExpiresIn as any }),
    ]);

    await this.authRepository.createToken(
      {
        id: jti,
        userId: user.id,
        type: AuthTokenType.REFRESH,
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + refreshExpiresMs),
      },
      transaction,
    );

    return { accessToken, refreshToken, expiresIn: accessExpiresIn };
  }

  private async issueOneTimeToken(user: User, type: OneTimeTokenType, transaction?: Transaction): Promise<string> {
    await this.authRepository.revokeActiveTokensByUserAndType(user.id, type, undefined, transaction);

    const tokenId = generateTokenId();
    const expiresIn = this.getOneTimeExpiresIn(type);
    const expiresMs = parseDurationToMs(expiresIn, 60 * 60 * 1000);

    const payload: OneTimeJwtPayload = {
      sub: user.id,
      id: user.id,
      email: user.email,
      role: user.role,
      tokenId,
      type,
    };

    const signedJwt = await this.jwtService.signAsync(payload as any, {
      secret: this.getJwtSecret(),
      expiresIn: expiresIn as any,
    });

    await this.authRepository.createToken(
      {
        id: tokenId,
        userId: user.id,
        type,
        tokenHash: hashToken(signedJwt),
        expiresAt: new Date(Date.now() + expiresMs),
      },
      transaction,
    );

    return signedJwt;
  }

  private async verifyOneTimeToken(rawToken: string | null, expectedType: OneTimeTokenType) {
    if (!rawToken) {
      throw new UnauthorizedAppException('Invalid or expired token');
    }

    try {
      const secret = this.getJwtSecret();
      const payload = await this.jwtService.verifyAsync<OneTimeJwtPayload>(rawToken, { secret });

      if (payload.type !== expectedType || !payload.tokenId || !(payload.sub || payload.id)) {
        throw new Error('Token type or payload mismatch');
      }

      return await this.verifyOneTimeTokenRecord(rawToken, payload, expectedType);
    } catch {
      throw new UnauthorizedAppException('Invalid or expired token');
    }
  }

  private async verifyOneTimeTokenRecord(rawToken: string, payload: OneTimeJwtPayload, expectedType: OneTimeTokenType) {
    const tokenHash = hashToken(rawToken);
    const tokenRecord = await this.authRepository.findTokenByIdAndHash(payload.tokenId, tokenHash, expectedType);

    if (!tokenRecord || tokenRecord.consumedAt || tokenRecord.revokedAt || tokenRecord.expiresAt <= new Date()) {
      throw new UnauthorizedAppException('Invalid or expired token');
    }

    const user = await this.authRepository.findUserById(payload.sub || payload.id, true);
    if (!user || user.isBlocked) {
      throw new UnauthorizedAppException('Invalid or expired token');
    }

    return { user, tokenRecord };
  }

  private getOneTimeExpiresIn(type: OneTimeTokenType): string {
    switch (type) {
      case AuthTokenType.INVITATION:
        return this.configService.get<string>('jwtInvitationExpiresIn') || '7d';
      case AuthTokenType.RESET:
        return this.configService.get<string>('jwtResetExpiresIn') || '1h';
      case AuthTokenType.EMAIL_VERIFICATION:
        return this.configService.get<string>('jwtVerificationExpiresIn') || '24h';
    }
  }

  private getCookieOptions(): AuthCookieOptions {
    const isProduction = this.configService.get<string>('nodeEnv') === 'production';
    const accessName = this.configService.get<string>('authCookies.accessName') || 'app_access';
    const refreshName = this.configService.get<string>('authCookies.refreshName') || 'app_refresh';
    const accessExpiresIn = this.configService.get<string>('jwtExpiresIn') || '15m';
    const refreshExpiresIn = this.configService.get<string>('jwtRefreshExpiresIn') || '7d';

    return {
      accessName,
      refreshName,
      isProduction,
      accessMaxAgeMs: parseDurationToMs(accessExpiresIn, 15 * 60 * 1000),
      refreshMaxAgeMs: parseDurationToMs(refreshExpiresIn, 7 * 24 * 60 * 60 * 1000),
    };
  }

  private getJwtSecret(): string {
    const secret = this.configService.get<string>('jwtSecret');
    if (!secret) {
      throw new Error('JWT_SECRET is not configured');
    }
    return secret;
  }

  private async runInTransaction<T>(callback: (transaction?: Transaction) => Promise<T>): Promise<T> {
    if (this.sequelize && typeof this.sequelize.transaction === 'function') {
      return this.sequelize.transaction(async (transaction) => callback(transaction));
    }
    return callback(undefined);
  }

  private sendInBackground(label: string, action: () => Promise<void>): void {
    void action().catch((error) => {
      this.logger.error(`Failed to send ${label}: ${error instanceof Error ? error.message : String(error)}`);
    });
  }
}
