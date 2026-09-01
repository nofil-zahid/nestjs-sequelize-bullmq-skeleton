import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

interface MemoryCacheEntry {
  value: string;
  expiresAt: number | null;
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private isConnected = false;
  private memoryCache = new Map<string, MemoryCacheEntry>();

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    await this.initClient();
  }

  async onModuleDestroy() {
    if (this.client) {
      try {
        await this.client.quit();
      } catch (err) {
        this.logger.warn(`Error closing Redis connection: ${err}`);
      }
    }
  }

  private async initClient() {
    const redisUrl = this.configService.get<string>('redisUrl');
    const redisHost = this.configService.get<string>('redisHost') || 'localhost';
    const redisPort = this.configService.get<number>('redisPort') || 6379;

    try {
      this.client = redisUrl
        ? new Redis(redisUrl, {
            lazyConnect: true,
            maxRetriesPerRequest: 1,
            retryStrategy: () => null, // Don't retry indefinitely
          })
        : new Redis({
            host: redisHost,
            port: redisPort,
            lazyConnect: true,
            maxRetriesPerRequest: 1,
            retryStrategy: () => null,
          });

      this.client.on('connect', () => {
        this.isConnected = true;
        this.logger.log('Successfully connected to Redis server');
      });

      this.client.on('error', (err) => {
        if (this.isConnected) {
          this.logger.warn(`Redis error: ${err.message}. Switching to in-memory fallback.`);
        }
        this.isConnected = false;
      });

      await this.client.connect();
      this.isConnected = true;
    } catch (err: any) {
      this.isConnected = false;
      this.logger.warn(
        `Could not connect to Redis at ${redisUrl || `${redisHost}:${redisPort}`}: ${err.message}. Falling back to in-memory cache.`,
      );
    }
  }

  getClientStatus(): { isConnected: boolean; mode: 'redis' | 'in-memory' } {
    return {
      isConnected: this.isConnected,
      mode: this.isConnected ? 'redis' : 'in-memory',
    };
  }

  async get<T = any>(key: string): Promise<T | null> {
    if (this.isConnected && this.client) {
      try {
        const data = await this.client.get(key);
        if (!data) return null;
        return JSON.parse(data) as T;
      } catch {
        // Fallback on error
      }
    }

    const item = this.memoryCache.get(key);
    if (!item) return null;

    if (item.expiresAt && Date.now() > item.expiresAt) {
      this.memoryCache.delete(key);
      return null;
    }

    try {
      return JSON.parse(item.value) as T;
    } catch {
      return item.value as unknown as T;
    }
  }

  async set(key: string, value: any, ttlSeconds?: number): Promise<void> {
    const stringValue = typeof value === 'string' ? value : JSON.stringify(value);

    if (this.isConnected && this.client) {
      try {
        if (ttlSeconds && ttlSeconds > 0) {
          await this.client.set(key, stringValue, 'EX', ttlSeconds);
        } else {
          await this.client.set(key, stringValue);
        }
        return;
      } catch {
        // Fallback to memory on error
      }
    }

    const expiresAt = ttlSeconds && ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null;
    this.memoryCache.set(key, { value: stringValue, expiresAt });
  }

  async del(key: string): Promise<boolean> {
    let deleted = false;

    if (this.isConnected && this.client) {
      try {
        const res = await this.client.del(key);
        deleted = res > 0;
      } catch {
        // Fallback
      }
    }

    const memDeleted = this.memoryCache.delete(key);
    return deleted || memDeleted;
  }

  async has(key: string): Promise<boolean> {
    const val = await this.get(key);
    return val !== null;
  }

  async flush(): Promise<void> {
    if (this.isConnected && this.client) {
      try {
        await this.client.flushdb();
      } catch {
        // Ignore
      }
    }
    this.memoryCache.clear();
  }
}
