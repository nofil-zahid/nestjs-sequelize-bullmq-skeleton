import { envSchema, type Env } from './env.validation';

export interface DatabaseConfig {
  url: string;
  host: string;
  port: number;
  username: string;
  password: string;
  name: string;
  defaultSchema: string;
  sync: boolean;
  ssl: boolean;
  testName: string;
}

export interface AuthCookiesConfig {
  accessName: string;
  refreshName: string;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export type EmailProviderType = 'smtp' | 'brevo';

export interface EmailConfig {
  provider: EmailProviderType;
  brevoApiKey: string;
}

export interface AppConfig {
  nodeEnv: string;
  port: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  jwtRefreshExpiresIn: string;
  jwtInvitationExpiresIn: string;
  jwtResetExpiresIn: string;
  jwtVerificationExpiresIn: string;
  authCookies: AuthCookiesConfig;
  frontendUrl: string;
  corsOrigins: string[];
  workersEnabled: boolean;
  email: EmailConfig;
  smtp: SmtpConfig;
  databaseUrl: string;
  database: DatabaseConfig;
  redisUrl: string;
  redisHost: string;
  redisPort: number;
}

const DEV_JWT_FALLBACK = 'dev_only_local_jwt_secret_change_before_production_2026';

export default (): AppConfig => {
  const parsedEnv: Env = envSchema.parse(process.env);
  const jwtSecret = parsedEnv.JWT_SECRET.trim() || (parsedEnv.NODE_ENV === 'production' ? '' : DEV_JWT_FALLBACK);

  const corsOrigins = parsedEnv.CORS_ORIGINS.trim()
    ? parsedEnv.CORS_ORIGINS.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    : [parsedEnv.FRONTEND_URL];

  return {
    nodeEnv: parsedEnv.NODE_ENV,
    port: parsedEnv.PORT,
    jwtSecret,
    jwtExpiresIn: parsedEnv.JWT_EXPIRES_IN,
    jwtRefreshExpiresIn: parsedEnv.JWT_REFRESH_EXPIRES_IN,
    jwtInvitationExpiresIn: parsedEnv.JWT_INVITATION_EXPIRES_IN,
    jwtResetExpiresIn: parsedEnv.JWT_RESET_EXPIRES_IN,
    jwtVerificationExpiresIn: parsedEnv.JWT_VERIFICATION_EXPIRES_IN,
    authCookies: {
      accessName: parsedEnv.AUTH_COOKIE_ACCESS_NAME,
      refreshName: parsedEnv.AUTH_COOKIE_REFRESH_NAME,
    },
    frontendUrl: parsedEnv.FRONTEND_URL.replace(/\/+$/, ''),
    corsOrigins,
    workersEnabled: parsedEnv.WORKERS_ENABLED,
    email: {
      provider: parsedEnv.EMAIL_PROVIDER,
      brevoApiKey: parsedEnv.BREVO_API_KEY.trim(),
    },
    smtp: {
      host: parsedEnv.SMTP_HOST.trim(),
      port: parsedEnv.SMTP_PORT,
      secure: parsedEnv.SMTP_SECURE === 'true',
      user: parsedEnv.SMTP_USER.trim(),
      pass: parsedEnv.SMTP_PASS,
      from: parsedEnv.EMAIL_FROM.trim(),
    },
    databaseUrl: parsedEnv.DATABASE_URL || '',
    database: {
      url: parsedEnv.DATABASE_URL || '',
      host: parsedEnv.DB_HOST,
      port: parsedEnv.DB_PORT,
      username: parsedEnv.DB_USERNAME,
      password: parsedEnv.DB_PASSWORD,
      name: parsedEnv.DB_NAME,
      defaultSchema: parsedEnv.DB_DEFAULT_SCHEMA,
      sync: false,
      ssl: parsedEnv.DB_SSL === 'true',
      testName: parsedEnv.DB_TEST_NAME || '',
    },
    redisUrl: parsedEnv.REDIS_URL || '',
    redisHost: parsedEnv.REDIS_HOST || 'localhost',
    redisPort: parsedEnv.REDIS_PORT || 6379,
  };
};
