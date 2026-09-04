import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AppService {
  constructor(private readonly configService: ConfigService) {}

  getInfo() {
    return {
      name: 'NestJS Production Boilerplate API',
      version: '1.0.0',
      environment: this.configService.get<string>('nodeEnv') || 'development',
      documentation: {
        health: 'GET /api/health',
        auth: {
          register: 'POST /api/auth/register',
          login: 'POST /api/auth/login',
          refresh: 'POST /api/auth/refresh',
          profile: 'GET /api/auth/profile (Bearer token required)',
        },
        users: {
          list: 'GET /api/users (Admin/Manager role required)',
          create: 'POST /api/users (Admin role required)',
          getById: 'GET /api/users/:id',
          update: 'PATCH /api/users/:id (Admin role required)',
          delete: 'DELETE /api/users/:id (Admin role required)',
        },
        jobs: {
          enqueue: 'POST /api/jobs (Bearer token required)',
          list: 'GET /api/jobs (Bearer token required)',
          status: 'GET /api/jobs/:id (Bearer token required)',
        },
      },
      seededCredentials: {
        admin: { email: 'admin@example.com', password: 'Admin123!' },
        user: { email: 'user@example.com', password: 'User123!' },
      },
    };
  }
}
