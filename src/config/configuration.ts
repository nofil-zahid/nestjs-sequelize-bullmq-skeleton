import { envSchema, type Env } from './env.validation';

export interface AppConfig {
  nodeEnv: string;
  port: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  databaseUrl: string;
  redisUrl: string;
  redisHost: string;
  redisPort: number;
}

export default (): AppConfig => {
  const parsedEnv: Env = envSchema.parse(process.env);

  return {
    nodeEnv: parsedEnv.NODE_ENV,
    port: parsedEnv.PORT,
    jwtSecret: parsedEnv.JWT_SECRET,
    jwtExpiresIn: parsedEnv.JWT_EXPIRES_IN,
    databaseUrl: parsedEnv.DATABASE_URL || '',
    redisUrl: parsedEnv.REDIS_URL || '',
    redisHost: parsedEnv.REDIS_HOST || 'localhost',
    redisPort: parsedEnv.REDIS_PORT || 6379,
  };
};
