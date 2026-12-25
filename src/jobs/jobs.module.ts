import { Inject, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { Queue } from 'bullmq';
import { createBullMQConnection, type ManagedBullMQConnection } from './bullmq.connection';
import {
  JOBS_QUEUE_CONNECTION_TOKEN,
  JOBS_QUEUE_NAME,
  JOBS_QUEUE_TOKEN,
  JOBS_REMOVE_ON_COMPLETE,
  JOBS_REMOVE_ON_FAIL,
} from './jobs.constants';
import { JobsController } from './jobs.controller';
import { JobsService } from './jobs.service';
import { JobsWorker } from './jobs.worker';

@Module({
  imports: [JwtModule],
  controllers: [JobsController],
  providers: [
    {
      provide: JOBS_QUEUE_CONNECTION_TOKEN,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): ManagedBullMQConnection | null => {
        if (configService.get<string>('nodeEnv') === 'test') {
          return null;
        }
        return createBullMQConnection(configService, 'jobs-queue', new Logger('JobsQueue'));
      },
    },
    {
      provide: JOBS_QUEUE_TOKEN,
      inject: [JOBS_QUEUE_CONNECTION_TOKEN],
      useFactory: (managed: ManagedBullMQConnection | null): Queue | null => {
        if (!managed) {
          return null;
        }
        return new Queue(JOBS_QUEUE_NAME, {
          connection: managed.connection,
          defaultJobOptions: {
            removeOnComplete: JOBS_REMOVE_ON_COMPLETE,
            removeOnFail: JOBS_REMOVE_ON_FAIL,
            attempts: 3,
            backoff: {
              type: 'exponential',
              delay: 1000,
            },
          },
        });
      },
    },
    JobsService,
    JobsWorker,
  ],
  exports: [JobsService, JobsWorker],
})
export class JobsModule implements OnModuleDestroy {
  private readonly logger = new Logger(JobsModule.name);

  constructor(
    @Inject(JOBS_QUEUE_TOKEN) private readonly jobsQueue: Queue | null,
    @Inject(JOBS_QUEUE_CONNECTION_TOKEN) private readonly managedConnection: ManagedBullMQConnection | null,
  ) {}

  async onModuleDestroy(): Promise<void> {
    if (this.jobsQueue) {
      try {
        await this.jobsQueue.close();
      } catch (error) {
        this.logger.warn(`Error closing jobs queue: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (this.managedConnection) {
      await this.managedConnection.close();
    }
  }
}
