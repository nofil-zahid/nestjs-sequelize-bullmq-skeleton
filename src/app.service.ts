import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AppService {
  constructor(private readonly configService: ConfigService) {}

  getInfo() {
    const isProduction = this.configService.get<string>('nodeEnv') === 'production';

    return {
      name: 'NestJS Production Boilerplate API',
      version: '1.0.0',
      environment: this.configService.get<string>('nodeEnv') || 'development',
      documentation: {
        health: 'GET /api/health',
        auth: {
          signUp: 'POST /api/auth/sign-up',
          verifyEmail: 'POST /api/auth/verify-email',
          signIn: 'POST /api/auth/sign-in',
          refresh: 'POST /api/auth/refresh',
          signOut: 'POST /api/auth/sign-out',
          forgotPassword: 'POST /api/auth/forgot-password',
          resetPassword: 'POST /api/auth/reset-password',
          setPassword: 'POST /api/auth/set-password',
          resendVerification: 'POST /api/auth/resend-verification',
          resendInvite: 'POST /api/auth/resend-invite',
          validateToken: 'GET /api/auth/validate-token',
          profile: 'GET /api/auth/profile (Auth required)',
          updateProfile: 'PATCH /api/auth/profile (Auth required)',
          changePassword: 'POST /api/auth/change-password (Auth required)',
          invite: 'POST /api/auth/invite (Admin role required)',
        },
        users: {
          list: 'GET /api/users (Admin/Manager role required)',
          create: 'POST /api/users (Admin role required)',
          getById: 'GET /api/users/:id',
          update: 'PATCH /api/users/:id (Admin role required)',
          delete: 'DELETE /api/users/:id (Admin role required)',
        },
        jobs: {
          enqueue: 'POST /api/jobs (Auth required)',
          list: 'GET /api/jobs (Auth required)',
          status: 'GET /api/jobs/:id (Auth required)',
        },
      },
      ...(!isProduction
        ? {
            seededCredentials: {
              admin: { email: 'admin@example.com', password: 'Admin123!' },
              user: { email: 'user@example.com', password: 'User123!' },
            },
          }
        : {}),
    };
  }
}
