import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { ZodValidationPipe } from '../../src/common/pipes/validation.pipe';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { ResponseInterceptor } from '../../src/common/interceptors/response.interceptor';

describe('Nest Boilerplate (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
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
      expect(res.body.data.services.database).toHaveProperty('status', 'healthy');
    });
  });

  describe('Authentication and User Flow', () => {
    let accessToken: string;

    it('/api/auth/login (POST) should login with seeded admin credentials', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({
          email: 'admin@example.com',
          password: 'Admin123!',
        })
        .expect(200);

      expect(res.body.data).toHaveProperty('tokens');
      expect(res.body.data.tokens).toHaveProperty('accessToken');
      expect(res.body.data.user.email).toBe('admin@example.com');
      accessToken = res.body.data.tokens.accessToken;
    });

    it('/api/auth/profile (GET) should fetch profile using access token', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/auth/profile')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body.data.email).toBe('admin@example.com');
      expect(res.body.data.roles).toContain('admin');
    });

    it('/api/users (GET) should list users for admin', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/users')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(res.body.data.items.length).toBeGreaterThanOrEqual(2);
    });

    it('/api/auth/register (POST) should register a new user', async () => {
      const uniqueEmail = `newuser_${Date.now()}@example.com`;
      const res = await request(app.getHttpServer())
        .post('/api/auth/register')
        .send({
          name: 'Test New User',
          email: uniqueEmail,
          password: 'Password123!',
        })
        .expect(201);

      expect(res.body.data.user.email).toBe(uniqueEmail);
      expect(res.body.data.tokens).toHaveProperty('accessToken');
    });

    it('/api/auth/profile (GET) without token should return 401', async () => {
      await request(app.getHttpServer()).get('/api/auth/profile').expect(401);
    });
  });

  describe('Jobs Flow', () => {
    let token: string;

    beforeAll(async () => {
      const res = await request(app.getHttpServer()).post('/api/auth/login').send({
        email: 'user@example.com',
        password: 'User123!',
      });
      token = res.body.data.tokens.accessToken;
    });

    it('/api/jobs (POST) should enqueue a background job', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/jobs')
        .set('Authorization', `Bearer ${token}`)
        .send({
          name: 'send-welcome-email',
          data: { email: 'user@example.com', subject: 'Welcome!' },
        })
        .expect(201);

      expect(res.body.data).toHaveProperty('id');
      expect(res.body.data.status).toBe('queued');
    });
  });
});
