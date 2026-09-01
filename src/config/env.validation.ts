import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(5000),
  JWT_SECRET: z.string().default('nest_boilerplate_jwt_secret_key_2026'),
  JWT_EXPIRES_IN: z.string().default('1d'),
  DATABASE_URL: z.string().optional().default(''),
  REDIS_URL: z.string().optional().default('redis://localhost:6379'),
  REDIS_HOST: z.string().optional().default('localhost'),
  REDIS_PORT: z.coerce.number().optional().default(6379),
});

export type Env = z.infer<typeof envSchema>;
