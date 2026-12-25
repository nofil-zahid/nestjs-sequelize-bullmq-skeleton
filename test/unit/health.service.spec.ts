import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { HealthService } from '../../src/health/health.service';
import { DatabaseService } from '../../src/database/database.service';
import { JobsService } from '../../src/jobs/jobs.service';
import { MailService } from '../../src/modules/mail/mail.service';
import { RedisService } from '../../src/redis/redis.service';

describe('HealthService (Unit)', () => {
  let healthService: HealthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockReturnValue('test'),
          },
        },
        {
          provide: DatabaseService,
          useValue: {
            checkHealth: jest.fn().mockResolvedValue({ status: 'healthy', userCount: 2, jobCount: 0 }),
          },
        },
        {
          provide: RedisService,
          useValue: {
            getClientStatus: jest.fn().mockReturnValue({ isConnected: false, mode: 'in-memory' }),
          },
        },
        {
          provide: JobsService,
          useValue: {
            getQueueHealth: jest.fn().mockResolvedValue({ status: 'healthy', counts: { waiting: 0 } }),
          },
        },
        {
          provide: MailService,
          useValue: {
            getQueueHealth: jest.fn().mockResolvedValue({ status: 'healthy', counts: { waiting: 0 } }),
          },
        },
      ],
    }).compile();

    healthService = module.get<HealthService>(HealthService);
  });

  it('should be defined', () => {
    expect(healthService).toBeDefined();
  });

  it('should return health status including queues', async () => {
    const health = await healthService.getHealth();
    expect(health.status).toBe('ok');
    expect(health.services.database.status).toBe('healthy');
    expect(health.services.cache.mode).toBe('in-memory');
    expect(health.services.queues.jobs.status).toBe('healthy');
    expect(health.services.queues.email.status).toBe('healthy');
  });
});
