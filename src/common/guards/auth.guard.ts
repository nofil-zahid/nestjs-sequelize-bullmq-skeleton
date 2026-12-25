import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AuthenticatedRequest } from '../types/request.type';
import { extractAccessToken } from '../utils/auth-cookies';
import { User } from '../../database/models/user.model';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    @InjectModel(User) private readonly userModel: typeof User,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const accessCookieName = this.configService.get<string>('authCookies.accessName') || 'app_access';
    const token = extractAccessToken(request, accessCookieName);

    if (!token) {
      throw new UnauthorizedException('Authentication required');
    }

    const payload = await this.verifyAccessToken(token);
    const userId = payload.sub || payload.id;
    if (!userId || typeof userId !== 'string') {
      throw new UnauthorizedException('Invalid or expired authentication token');
    }

    const user = await this.userModel.findByPk(userId);
    if (!user || user.isBlocked || !user.isEmailVerified || !user.invitationAccepted) {
      throw new UnauthorizedException('Invalid or expired authentication token');
    }

    request.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      roles: [user.role],
      fullName: user.fullName,
    };

    return true;
  }

  private async verifyAccessToken(token: string): Promise<Record<string, any>> {
    try {
      const secret = this.configService.get<string>('jwtSecret');
      const payload = await this.jwtService.verifyAsync<Record<string, any>>(token, { secret });

      // Reject refresh and one-time tokens (invitation, reset, verification) as session access tokens.
      if (payload.type && payload.type !== 'access') {
        throw new UnauthorizedException('Invalid token type');
      }

      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired authentication token');
    }
  }
}
