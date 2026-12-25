import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { ZodValidationPipe } from '../../src/common/pipes/validation.pipe';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { ResponseInterceptor } from '../../src/common/interceptors/response.interceptor';

describe('Auth & App (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ZodValidationPipe());
    app.useGlobalFilters(new HttpExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Root and Health', () => {
    it('/api (GET) should return API overview info', async () => {
      const res = await request(app.getHttpServer()).get('/api').expect(200);
      expect(res.body.data).toHaveProperty('name');
      expect(res.body.data).toHaveProperty('version', '1.0.0');
    });

    it('/api/health (GET) should return healthy status', async () => {
      const res = await request(app.getHttpServer()).get('/api/health').expect(200);
      expect(res.body.data).toHaveProperty('status', 'ok');
    });
  });

  describe('Authentication Flow (PostgreSQL)', () => {
    let cookies: string[] = [];

    it('/api/auth/sign-in (POST) should login with seeded admin credentials and set httpOnly cookies', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/sign-in')
        .send({
          email: 'admin@example.com',
          password: 'Admin123!',
        })
        .expect(200);

      expect(res.body.data.user.email).toBe('admin@example.com');
      expect(res.body.data.user.passwordHash).toBeUndefined();
      expect(res.body.data.accessToken).toBeUndefined();
      expect(res.body.data.refreshToken).toBeUndefined();
      const setCookie = res.headers['set-cookie'];
      cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
      expect(cookies.some((c) => c.startsWith('app_access=') && c.includes('HttpOnly'))).toBe(true);
      expect(cookies.some((c) => c.startsWith('app_refresh=') && c.includes('HttpOnly'))).toBe(true);
    });

    it('/api/auth/profile (GET) should fetch profile using cookie', async () => {
      const res = await request(app.getHttpServer()).get('/api/auth/profile').set('Cookie', cookies).expect(200);

      expect(res.body.data.email).toBe('admin@example.com');
      expect(res.body.data.roles).toContain('admin');
      expect(res.body.data.passwordHash).toBeUndefined();
    });

    it('/api/auth/profile (GET) without token should return 401', async () => {
      await request(app.getHttpServer()).get('/api/auth/profile').expect(401);
    });

    it('/api/auth/refresh (POST) should rotate cookies', async () => {
      const res = await request(app.getHttpServer()).post('/api/auth/refresh').set('Cookie', cookies).send({}).expect(200);

      expect(res.body.data.user.email).toBe('admin@example.com');
      const setCookie = res.headers['set-cookie'];
      cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
    });

    it('/api/auth/sign-out (POST) should clear cookies', async () => {
      await request(app.getHttpServer()).post('/api/auth/sign-out').set('Cookie', cookies).send({}).expect(200);
    });
  });
});
