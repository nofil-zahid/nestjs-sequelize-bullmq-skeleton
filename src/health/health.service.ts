import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../database/database.service';
import { JobsService } from '../jobs/jobs.service';
import { MailService } from '../modules/mail/mail.service';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly configService: ConfigService,
    private readonly databaseService: DatabaseService,
    private readonly redisService: RedisService,
    @Optional() private readonly jobsService?: JobsService,
    @Optional() private readonly mailService?: MailService,
  ) {}

  async getHealth() {
    const memory = process.memoryUsage();
    const [dbHealth, jobsQueueHealth, emailQueueHealth] = await Promise.all([
      this.databaseService.checkHealth(),
      this.jobsService ? this.jobsService.getQueueHealth() : Promise.resolve({ status: 'unhealthy' as const }),
      this.mailService ? this.mailService.getQueueHealth() : Promise.resolve({ status: 'unhealthy' as const }),
    ]);
    const redisStatus = this.redisService.getClientStatus();

    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
      environment: this.configService.get<string>('nodeEnv'),
      nodeVersion: process.version,
      memory: {
        rssMb: Math.round((memory.rss / 1024 / 1024) * 100) / 100,
        heapUsedMb: Math.round((memory.heapUsed / 1024 / 1024) * 100) / 100,
        heapTotalMb: Math.round((memory.heapTotal / 1024 / 1024) * 100) / 100,
      },
      services: {
        database: dbHealth,
        cache: redisStatus,
        queues: {
          jobs: jobsQueueHealth,
          email: emailQueueHealth,
        },
      },
    };
  }
}
