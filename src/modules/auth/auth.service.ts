import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { UsersService } from '../users/users.service';
import { RegisterDto, LoginDto, RefreshTokenDto } from './dto/auth.dto';
import { AuthResponse, AuthTokens, JwtPayload } from './types/auth.interface';
import { Role } from '../../common/constants/role.constant';
import { UserStatus } from '../../common/constants/status.constant';
import { UnauthorizedAppException, AppException } from '../../common/exceptions/app.exception';
import { UserResponse } from '../users/types/user.interface';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(registerDto: RegisterDto): Promise<AuthResponse> {
    const user = await this.usersService.create({
      email: registerDto.email,
      password: registerDto.password,
      name: registerDto.name,
      roles: [Role.USER],
      status: UserStatus.ACTIVE,
    });

    const tokens = await this.generateTokens(user);
    this.logger.log(`User registered successfully: ${user.email}`);

    return {
      user,
      tokens,
    };
  }

  async login(loginDto: LoginDto): Promise<AuthResponse> {
    const userRecord = await this.usersService.findByEmail(loginDto.email);
    if (!userRecord) {
      throw new UnauthorizedAppException('Invalid email or password');
    }

    if (userRecord.status !== UserStatus.ACTIVE) {
      throw new AppException('Your account is inactive or suspended');
    }

    const isPasswordValid = await bcrypt.compare(loginDto.password, userRecord.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedAppException('Invalid email or password');
    }

    const user = this.usersService.sanitizeUser(userRecord);
    const tokens = await this.generateTokens(user);

    this.logger.log(`User logged in successfully: ${user.email}`);
    return {
      user,
      tokens,
    };
  }

  async refreshToken(dto: RefreshTokenDto): Promise<AuthTokens> {
    try {
      const secret = this.configService.get<string>('jwtSecret');
      const payload: JwtPayload = await this.jwtService.verifyAsync(dto.refreshToken, { secret });

      const user = await this.usersService.findById(payload.sub || payload.id);
      if (!user) {
        throw new UnauthorizedAppException('Invalid refresh token: user not found');
      }

      return this.generateTokens(user);
    } catch {
      throw new UnauthorizedAppException('Invalid or expired refresh token');
    }
  }

  async getProfile(userId: string): Promise<UserResponse> {
    return this.usersService.findById(userId);
  }

  async generateTokens(user: { id: string; email: string; roles: Role[]; name?: string }): Promise<AuthTokens> {
    const payload: JwtPayload = {
      sub: user.id,
      id: user.id,
      email: user.email,
      roles: user.roles,
      name: user.name,
    };

    const secret = this.configService.get<string>('jwtSecret');
    const expiresIn = (this.configService.get<string>('jwtExpiresIn') || '1d') as any;

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload as any, {
        secret,
        expiresIn,
      }),
      this.jwtService.signAsync(
        { sub: user.id, id: user.id, type: 'refresh' },
        {
          secret,
          expiresIn: '7d' as any,
        },
      ),
    ]);

    return {
      accessToken,
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: String(expiresIn),
    };
  }
}
