import { Controller, Post, Get, Patch, Body, Req, Res, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import {
  ChangePasswordDto,
  changePasswordSchema,
  EmailOnlyDto,
  emailOnlySchema,
  InviteUserDto,
  inviteUserSchema,
  RefreshTokenDto,
  refreshTokenSchema,
  SignInDto,
  signInSchema,
  SignOutDto,
  signOutSchema,
  SignUpDto,
  signUpSchema,
  TokenPasswordDto,
  tokenPasswordSchema,
  UpdateProfileDto,
  updateProfileSchema,
  VerifyEmailDto,
  verifyEmailSchema,
} from './dto/auth.dto';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/constants/role.constant';
import { AuthGuard } from '../../common/guards/auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import type { AuthenticatedUser } from '../../common/types/request.type';
import { ZodValidationPipe } from '../../common/pipes/validation.pipe';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('sign-up')
  async signUp(@Body(new ZodValidationPipe(signUpSchema)) dto: SignUpDto) {
    return this.authService.signUp(dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(@Req() req: Request, @Body(new ZodValidationPipe(verifyEmailSchema)) dto: VerifyEmailDto) {
    return this.authService.verifyEmail(req, dto?.accessToken);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  async signIn(@Body(new ZodValidationPipe(signInSchema)) dto: SignInDto, @Res({ passthrough: true }) res: Response) {
    return this.authService.signIn(dto, res);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(refreshTokenSchema)) dto: RefreshTokenDto,
  ) {
    return this.authService.refresh(req, res, dto?.refreshToken);
  }

  @Public()
  @Post('sign-out')
  @HttpCode(HttpStatus.OK)
  async signOut(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body(new ZodValidationPipe(signOutSchema)) dto: SignOutDto,
  ) {
    return this.authService.signOut(req, res, dto?.refreshToken);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(@Body(new ZodValidationPipe(emailOnlySchema)) dto: EmailOnlyDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(@Req() req: Request, @Body(new ZodValidationPipe(tokenPasswordSchema)) dto: TokenPasswordDto) {
    return this.authService.resetPassword(req, dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('set-password')
  @HttpCode(HttpStatus.OK)
  async setPassword(@Req() req: Request, @Body(new ZodValidationPipe(tokenPasswordSchema)) dto: TokenPasswordDto) {
    return this.authService.setPassword(req, dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  async resendVerification(@Body(new ZodValidationPipe(emailOnlySchema)) dto: EmailOnlyDto) {
    return this.authService.resendVerification(dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('resend-invite')
  @HttpCode(HttpStatus.OK)
  async resendInvite(@Body(new ZodValidationPipe(emailOnlySchema)) dto: EmailOnlyDto) {
    return this.authService.resendInvite(dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Get('validate-token')
  async validateToken(@Req() req: Request) {
    return this.authService.validateToken(req);
  }

  @UseGuards(AuthGuard)
  @Get('profile')
  async getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getProfile(user.id);
  }

  @UseGuards(AuthGuard)
  @Patch('profile')
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(updateProfileSchema)) dto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(user.id, dto);
  }

  @UseGuards(AuthGuard)
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.id, dto);
  }

  @UseGuards(AuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  @Post('invite')
  async inviteUser(@Body(new ZodValidationPipe(inviteUserSchema)) dto: InviteUserDto) {
    return this.authService.inviteUser(dto);
  }
}
