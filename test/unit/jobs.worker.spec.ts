import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { UnrecoverableError } from 'bullmq';
import { JobsWorker } from '../../src/jobs/jobs.worker';

describe('JobsWorker (Unit)', () => {
  let jobsWorker: JobsWorker;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobsWorker,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn().mockImplementation((key: string) => {
              if (key === 'nodeEnv') return 'test';
              if (key === 'workersEnabled') return false;
              return undefined;
            }),
          },
        },
      ],
    }).compile();

    jobsWorker = module.get<JobsWorker>(JobsWorker);
  });

  it('registers default handlers and supports custom handler registration', async () => {
    expect(jobsWorker.hasHandler('echo')).toBe(true);
    expect(jobsWorker.hasHandler('noop')).toBe(true);

    jobsWorker.registerHandler('custom-task', async (job) => ({ received: job.data.value }));
    expect(jobsWorker.hasHandler('custom-task')).toBe(true);

    const res = await jobsWorker.processJob({ id: '1', name: 'custom-task', data: { value: 42 } } as any);
    expect(res).toEqual({ received: 42 });
  });

  it('throws UnrecoverableError for unknown job names', async () => {
    await expect(jobsWorker.processJob({ id: '2', name: 'does-not-exist', data: {} } as any)).rejects.toThrow(UnrecoverableError);
  });

  it('skips starting BullMQ Worker when workersEnabled is false', async () => {
    jobsWorker.onModuleInit();
    await expect(jobsWorker.onModuleDestroy()).resolves.toBeUndefined();
  });
});
