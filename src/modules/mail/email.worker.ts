import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnrecoverableError, Worker, type Job } from 'bullmq';
import { createBullMQConnection, type ManagedBullMQConnection } from '../../jobs/bullmq.connection';
import { EMAIL_QUEUE_NAME, SmtpAuthError, type EmailSendPayload } from './email.constants';
import { EmailDispatcher } from './email.dispatcher';

@Injectable()
export class EmailWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EmailWorker.name);
  private worker: Worker<EmailSendPayload> | null = null;
  private managedConnection: ManagedBullMQConnection | null = null;

  constructor(
    private readonly configService: ConfigService,
    private readonly emailDispatcher: EmailDispatcher,
  ) {}

  onModuleInit(): void {
    const nodeEnv = this.configService.get<string>('nodeEnv') || 'development';
    const workersEnabled = this.configService.get<boolean>('workersEnabled') ?? true;

    if (!workersEnabled || nodeEnv === 'test') {
      this.logger.log(`EmailWorker disabled (workersEnabled=${workersEnabled}, nodeEnv=${nodeEnv})`);
      return;
    }

    this.managedConnection = createBullMQConnection(this.configService, 'email-worker', this.logger);
    this.worker = new Worker<EmailSendPayload>(EMAIL_QUEUE_NAME, async (job) => this.processJob(job), {
      connection: this.managedConnection.connection,
      concurrency: 5,
    });

    this.worker.on('failed', (job, err) => {
      this.logger.error(`Email job failed [${job?.id ?? 'unknown'}]: ${err.message}`);
    });

    this.worker.on('error', (err) => {
      this.logger.error(`EmailWorker error: ${err.message}`);
    });
  }

  async processJob(job: Pick<Job<EmailSendPayload>, 'id' | 'data'>): Promise<void> {
    try {
      await this.emailDispatcher.dispatch(job.data);
    } catch (error) {
      if (error instanceof SmtpAuthError) {
        throw new UnrecoverableError(error.message);
      }
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) {
      try {
        await this.worker.close();
      } catch (error) {
        this.logger.warn(`Error closing EmailWorker: ${error instanceof Error ? error.message : String(error)}`);
      }
      this.worker = null;
    }

    if (this.managedConnection) {
      await this.managedConnection.close();
      this.managedConnection = null;
    }
  }
}
