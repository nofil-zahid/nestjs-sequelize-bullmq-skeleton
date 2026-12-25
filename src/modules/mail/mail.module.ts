import { Global, Inject, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { createBullMQConnection, type ManagedBullMQConnection } from '../../jobs/bullmq.connection';
import {
  EMAIL_QUEUE_CONNECTION_TOKEN,
  EMAIL_QUEUE_NAME,
  EMAIL_QUEUE_TOKEN,
  EMAIL_REMOVE_ON_COMPLETE,
  EMAIL_REMOVE_ON_FAIL,
  type EmailSendPayload,
} from './email.constants';
import { EmailDispatcher } from './email.dispatcher';
import { EmailWorker } from './email.worker';
import { MailService } from './mail.service';
import { BrevoEmailProvider } from './providers/brevo-email.provider';
import { SmtpEmailProvider } from './providers/smtp-email.provider';

@Global()
@Module({
  providers: [
    SmtpEmailProvider,
    BrevoEmailProvider,
    EmailDispatcher,
    {
      provide: EMAIL_QUEUE_CONNECTION_TOKEN,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): ManagedBullMQConnection | null => {
        if (configService.get<string>('nodeEnv') === 'test') {
          return null;
        }
        return createBullMQConnection(configService, 'email-queue', new Logger('EmailQueue'));
      },
    },
    {
      provide: EMAIL_QUEUE_TOKEN,
      inject: [EMAIL_QUEUE_CONNECTION_TOKEN],
      useFactory: (managed: ManagedBullMQConnection | null): Queue<EmailSendPayload> | null => {
        if (!managed) {
          return null;
        }
        return new Queue<EmailSendPayload>(EMAIL_QUEUE_NAME, {
          connection: managed.connection,
          defaultJobOptions: {
            removeOnComplete: EMAIL_REMOVE_ON_COMPLETE,
            removeOnFail: EMAIL_REMOVE_ON_FAIL,
            attempts: 3,
            backoff: {
              type: 'exponential',
              delay: 2000,
            },
          },
        });
      },
    },
    EmailWorker,
    MailService,
  ],
  exports: [MailService, EmailDispatcher],
})
export class MailModule implements OnModuleDestroy {
  private readonly logger = new Logger(MailModule.name);

  constructor(
    @Inject(EMAIL_QUEUE_TOKEN) private readonly emailQueue: Queue<EmailSendPayload> | null,
    @Inject(EMAIL_QUEUE_CONNECTION_TOKEN) private readonly managedConnection: ManagedBullMQConnection | null,
  ) {}

  async onModuleDestroy(): Promise<void> {
    if (this.emailQueue) {
      try {
        await this.emailQueue.close();
      } catch (error) {
        this.logger.warn(`Error closing email queue: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (this.managedConnection) {
      await this.managedConnection.close();
    }
  }
}
