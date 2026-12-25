import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnrecoverableError, Worker, type Job } from 'bullmq';
import { createBullMQConnection, type ManagedBullMQConnection } from './bullmq.connection';
import { JOBS_QUEUE_NAME } from './jobs.constants';

export type JobHandler<TData = Record<string, any>, TResult = any> = (job: Job<TData>) => Promise<TResult>;

@Injectable()
export class JobsWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsWorker.name);
  private readonly handlers = new Map<string, JobHandler>();
  private worker: Worker | null = null;
  private managedConnection: ManagedBullMQConnection | null = null;

  constructor(private readonly configService: ConfigService) {
    this.registerDefaultHandlers();
  }

  onModuleInit(): void {
    const nodeEnv = this.configService.get<string>('nodeEnv') || 'development';
    const workersEnabled = this.configService.get<boolean>('workersEnabled') ?? true;

    if (!workersEnabled || nodeEnv === 'test') {
      this.logger.log(`JobsWorker disabled (workersEnabled=${workersEnabled}, nodeEnv=${nodeEnv})`);
      return;
    }

    this.managedConnection = createBullMQConnection(this.configService, 'jobs-worker', this.logger);
    this.worker = new Worker(JOBS_QUEUE_NAME, async (job) => this.processJob(job), {
      connection: this.managedConnection.connection,
      concurrency: 5,
    });

    this.worker.on('completed', (job) => {
      this.logger.log(`Job completed: ${job.name} [${job.id}]`);
    });

    this.worker.on('failed', (job, err) => {
      this.logger.error(`Job failed: ${job?.name ?? 'unknown'} [${job?.id ?? 'unknown'}] - ${err.message}`);
    });

    this.worker.on('error', (err) => {
      this.logger.error(`JobsWorker error: ${err.message}`);
    });
  }

  registerHandler<TData = Record<string, any>, TResult = any>(name: string, handler: JobHandler<TData, TResult>): void {
    this.handlers.set(name, handler as JobHandler);
  }

  hasHandler(name: string): boolean {
    return this.handlers.has(name);
  }

  async processJob(job: Job): Promise<any> {
    const handler = this.handlers.get(job.name);
    if (!handler) {
      throw new UnrecoverableError(`Unknown job handler: ${job.name}`);
    }

    return handler(job);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      try {
        await this.worker.close();
      } catch (error) {
        this.logger.warn(`Error closing JobsWorker: ${error instanceof Error ? error.message : String(error)}`);
      }
      this.worker = null;
    }

    if (this.managedConnection) {
      await this.managedConnection.close();
      this.managedConnection = null;
    }
  }

  private registerDefaultHandlers(): void {
    this.registerHandler('noop', async () => ({ ok: true }));
    this.registerHandler('echo', async (job) => {
      if (typeof job.updateProgress === 'function') {
        await job.updateProgress(100);
      }
      return {
        echoed: true,
        payload: job.data,
        processedAt: new Date().toISOString(),
      };
    });
    this.registerHandler('send-welcome-email', async (job) => {
      if (typeof job.updateProgress === 'function') {
        await job.updateProgress(100);
      }
      return {
        dispatched: true,
        payload: job.data,
        processedAt: new Date().toISOString(),
      };
    });
  }
}
