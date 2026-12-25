import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SequelizeModule, type SequelizeModuleOptions } from '@nestjs/sequelize';
import type { DatabaseConfig } from '../config/configuration';
import { DatabaseService } from './database.service';
import { models } from './models';

function buildConnectionFields(dbConfig: DatabaseConfig): {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
} {
  if (dbConfig.url) {
    const parsed = new URL(dbConfig.url);
    return {
      host: parsed.hostname || dbConfig.host,
      port: parsed.port ? parseInt(parsed.port, 10) : dbConfig.port,
      username: parsed.username ? decodeURIComponent(parsed.username) : dbConfig.username,
      password: parsed.password ? decodeURIComponent(parsed.password) : dbConfig.password,
      database: parsed.pathname.replace(/^\//, '') || dbConfig.name,
    };
  }

  return {
    host: dbConfig.host,
    port: dbConfig.port,
    username: dbConfig.username,
    password: dbConfig.password,
    database: dbConfig.name,
  };
}

@Global()
@Module({
  imports: [
    SequelizeModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService): SequelizeModuleOptions => {
        const dbConfig = configService.getOrThrow<DatabaseConfig>('database');
        const connection = buildConnectionFields(dbConfig);

        return {
          dialect: 'postgres',
          ...connection,
          models,
          autoLoadModels: true,
          synchronize: false,
          logging: false,
          pool: {
            min: 2,
            max: 10,
            acquire: 30000,
            idle: 10000,
          },
          define: {
            schema: dbConfig.defaultSchema,
            underscored: true,
            timestamps: true,
            paranoid: false,
          },
          dialectOptions: dbConfig.ssl
            ? {
                ssl: {
                  require: true,
                  rejectUnauthorized: false,
                },
              }
            : {},
        };
      },
    }),
    SequelizeModule.forFeature(models),
  ],
  providers: [DatabaseService],
  exports: [DatabaseService, SequelizeModule],
})
export class DatabaseModule {}
