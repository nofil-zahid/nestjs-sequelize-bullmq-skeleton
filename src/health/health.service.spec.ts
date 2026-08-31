import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { HealthService } from './health.service';
import { DatabaseService } from '../database/database.service';
import { RedisService } from '../redis/redis.service';

describe('HealthService', () => {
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
            checkHealth: jest.fn().mockResolvedValue({
              status: 'healthy',
              userCount: 2,
              jobCount: 0,
            }),
          },
        },
        {
          provide: RedisService,
          useValue: {
            getClientStatus: jest.fn().mockReturnValue({ isConnected: false, mode: 'in-memory' }),
          },
        },
      ],
    }).compile();

    healthService = module.get<HealthService>(HealthService);
  });

  it('should be defined', () => {
    expect(healthService).toBeDefined();
  });

  it('should return health status', async () => {
    const health = await healthService.getHealth();
    expect(health.status).toBe('ok');
    expect(health.services.database.status).toBe('healthy');
    expect(health.services.cache.mode).toBe('in-memory');
  });
});
