import { z } from 'zod';

const WEAK_SECRETS = new Set([
  'your_jwt_secret_key_here',
  'nest_boilerplate_jwt_secret_key_2026',
  'secret',
  'changeme',
  'jwt_secret',
]);

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().default(5000),
    JWT_SECRET: z.string().optional().default(''),
    JWT_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
    JWT_INVITATION_EXPIRES_IN: z.string().default('7d'),
    JWT_RESET_EXPIRES_IN: z.string().default('1h'),
    JWT_VERIFICATION_EXPIRES_IN: z.string().default('24h'),
    AUTH_COOKIE_ACCESS_NAME: z.string().default('app_access'),
    AUTH_COOKIE_REFRESH_NAME: z.string().default('app_refresh'),
    FRONTEND_URL: z.string().default('http://localhost:3000'),
    CORS_ORIGINS: z.string().optional().default(''),
    WORKERS_ENABLED: z
      .enum(['true', 'false'])
      .optional()
      .default('true')
      .transform((val) => val !== 'false'),
    EMAIL_PROVIDER: z.enum(['smtp', 'brevo']).optional().default('smtp'),
    BREVO_API_KEY: z.string().optional().default(''),
    SMTP_HOST: z.string().optional().default(''),
    SMTP_PORT: z.coerce.number().optional().default(587),
    SMTP_SECURE: z.string().optional().default('false'),
    SMTP_USER: z.string().optional().default(''),
    SMTP_PASS: z.string().optional().default(''),
    EMAIL_FROM: z.string().default('noreply@example.com'),
    ADMIN_EMAIL: z.string().optional().default(''),
    ADMIN_PASSWORD: z.string().optional().default(''),
    ADMIN_FULL_NAME: z.string().optional().default('System Administrator'),
    DATABASE_URL: z.string().optional().default(''),
    DB_HOST: z.string().default('localhost'),
    DB_PORT: z.coerce.number().default(5432),
    DB_USERNAME: z.string().default('postgres'),
    DB_PASSWORD: z.string().default('password'),
    DB_NAME: z.string().default('nestjs'),
    DB_DEFAULT_SCHEMA: z.string().default('public'),
    DB_SYNC: z.string().optional().default('false'),
    DB_SSL: z.string().optional().default('false'),
    DB_TEST_NAME: z.string().optional().default(''),
    REDIS_URL: z.string().optional().default('redis://localhost:6379'),
    REDIS_HOST: z.string().optional().default('localhost'),
    REDIS_PORT: z.coerce.number().optional().default(6379),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      const secret = env.JWT_SECRET.trim();
      if (!secret) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET is required in production',
        });
      } else if (secret.length < 32 || WEAK_SECRETS.has(secret)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET must be at least 32 characters and not a default placeholder in production',
        });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;
