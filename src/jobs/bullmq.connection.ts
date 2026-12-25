import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis, { type RedisOptions } from 'ioredis';

export interface ManagedBullMQConnection {
  connection: Redis;
  close: () => Promise<void>;
}

const MAX_RECONNECT_DELAY_MS = 10_000;

function buildBullMQRedisOptions(configService: ConfigService): { url?: string; options: RedisOptions } {
  const redisUrl = configService.get<string>('redisUrl')?.trim();
  const host = configService.get<string>('redisHost') || 'localhost';
  const port = configService.get<number>('redisPort') || 6379;

  const baseOptions: RedisOptions = {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
    lazyConnect: true,
    retryStrategy: (times: number) => Math.min(times * 500, MAX_RECONNECT_DELAY_MS),
  };

  if (redisUrl) {
    return { url: redisUrl, options: baseOptions };
  }

  return {
    options: {
      ...baseOptions,
      host,
      port,
    },
  };
}

/**
 * Creates a dedicated ioredis connection for BullMQ Queue or Worker instances
 * with structured lifecycle logging and safe shutdown cleanup.
 */
export function createBullMQConnection(configService: ConfigService, name: string, logger: Logger): ManagedBullMQConnection {
  const { url, options } = buildBullMQRedisOptions(configService);
  const connection = url ? new Redis(url, options) : new Redis(options);

  let isClosing = false;

  connection.on('ready', () => {
    logger.log(`[BullMQ:${name}] Redis connection ready`);
  });

  connection.on('reconnecting', (delayMs: number) => {
    if (!isClosing) {
      logger.warn(`[BullMQ:${name}] Redis reconnecting in ${delayMs}ms`);
    }
  });

  connection.on('error', (error: Error) => {
    if (!isClosing) {
      logger.error(`[BullMQ:${name}] Redis error: ${error.message}`);
    }
  });

  const close = async (): Promise<void> => {
    isClosing = true;
    try {
      if (connection.status !== 'end') {
        await connection.quit();
      }
    } catch (error) {
      logger.warn(
        `[BullMQ:${name}] Graceful quit failed, disconnecting: ${error instanceof Error ? error.message : String(error)}`,
      );
      connection.disconnect();
    }
  };

  return { connection, close };
}
