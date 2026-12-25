import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { UsersService } from '../../users/users.service';
import { extractCookieValue } from '../../../common/utils/auth-cookies';
import { AuthenticatedUser } from '../../../common/types/request.type';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    configService: ConfigService,
    private readonly usersService: UsersService,
  ) {
    const accessCookieName = configService.get<string>('authCookies.accessName') || 'app_access';
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        ExtractJwt.fromAuthHeaderAsBearerToken(),
        (req: Request) => extractCookieValue(req, accessCookieName),
      ]),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('jwtSecret') || '',
    });
  }

  async validate(payload: Record<string, any>): Promise<AuthenticatedUser> {
    if (payload.type && payload.type !== 'access') {
      throw new UnauthorizedException('Invalid token type');
    }

    const userId = payload.sub || payload.id;
    if (!userId || typeof userId !== 'string') {
      throw new UnauthorizedException('Invalid authentication token');
    }

    const user = await this.usersService.findEntityById(userId);
    if (!user || user.isBlocked || !user.isEmailVerified || !user.invitationAccepted) {
      throw new UnauthorizedException('User associated with token is unavailable');
    }

    return {
      id: user.id,
      email: user.email,
      role: user.role,
      roles: [user.role],
      fullName: user.fullName,
    };
  }
}
