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

export interface AppConfig {
  nodeEnv: string;
  port: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  databaseUrl: string;
  database: DatabaseConfig;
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
    database: {
      url: parsedEnv.DATABASE_URL || '',
      host: parsedEnv.DB_HOST,
      port: parsedEnv.DB_PORT,
      username: parsedEnv.DB_USERNAME,
      password: parsedEnv.DB_PASSWORD,
      name: parsedEnv.DB_NAME,
      defaultSchema: parsedEnv.DB_DEFAULT_SCHEMA,
      sync: parsedEnv.DB_SYNC === 'true',
      ssl: parsedEnv.DB_SSL === 'true',
      testName: parsedEnv.DB_TEST_NAME || '',
    },
    redisUrl: parsedEnv.REDIS_URL || '',
    redisHost: parsedEnv.REDIS_HOST || 'localhost',
    redisPort: parsedEnv.REDIS_PORT || 6379,
  };
};
