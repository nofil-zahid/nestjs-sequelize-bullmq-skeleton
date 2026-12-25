import { Test, TestingModule } from '@nestjs/testing';
import { JobsService } from '../../src/jobs/jobs.service';
import {
  JOBS_LIST_WINDOW_LIMIT,
  JOBS_QUEUE_CONNECTION_TOKEN,
  JOBS_QUEUE_TOKEN,
  JOBS_REMOVE_ON_COMPLETE,
  JOBS_REMOVE_ON_FAIL,
} from '../../src/jobs/jobs.constants';
import { JobStatus } from '../../src/common/constants/status.constant';
import { ResourceNotFoundException } from '../../src/common/exceptions/app.exception';

function createMockBullJob(overrides: Record<string, any> = {}) {
  return {
    id: 'job_1',
    name: 'echo',
    data: { hello: 'world' },
    timestamp: Date.now(),
    processedOn: undefined,
    finishedOn: undefined,
    progress: 0,
    attemptsMade: 0,
    opts: { attempts: 3 },
    returnvalue: undefined,
    failedReason: undefined,
    getState: jest.fn().mockResolvedValue('waiting'),
    ...overrides,
  };
}

describe('JobsService (Unit)', () => {
  let jobsService: JobsService;
  let queueMock: any;

  beforeEach(async () => {
    queueMock = {
      add: jest.fn(),
      getJob: jest.fn(),
      getJobs: jest.fn(),
      getJobCounts: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobsService,
        {
          provide: JOBS_QUEUE_TOKEN,
          useValue: queueMock,
        },
        {
          provide: JOBS_QUEUE_CONNECTION_TOKEN,
          useValue: {
            connection: { ping: jest.fn().mockResolvedValue('PONG') },
            close: jest.fn(),
          },
        },
      ],
    }).compile();

    jobsService = module.get<JobsService>(JobsService);
  });

  it('should be defined', () => {
    expect(jobsService).toBeDefined();
  });

  describe('enqueue', () => {
    it('enqueues job with bounded retention defaults', async () => {
      const bullJob = createMockBullJob({ id: 'job_123', name: 'echo' });
      queueMock.add.mockResolvedValue(bullJob);

      const job = await jobsService.enqueue({
        name: 'echo',
        data: { test: true },
        delayMs: 500,
        maxAttempts: 4,
      });

      expect(job.id).toBe('job_123');
      expect(job.status).toBe(JobStatus.QUEUED);
      expect(queueMock.add).toHaveBeenCalledWith(
        'echo',
        { test: true },
        expect.objectContaining({
          delay: 500,
          attempts: 4,
          removeOnComplete: JOBS_REMOVE_ON_COMPLETE,
          removeOnFail: JOBS_REMOVE_ON_FAIL,
        }),
      );
    });
  });

  describe('getJob', () => {
    it('returns mapped job when found', async () => {
      const bullJob = createMockBullJob({
        id: 'job_2',
        progress: 100,
        returnvalue: { ok: true },
        finishedOn: Date.now(),
        getState: jest.fn().mockResolvedValue('completed'),
      });
      queueMock.getJob.mockResolvedValue(bullJob);

      const job = await jobsService.getJob('job_2');
      expect(job.id).toBe('job_2');
      expect(job.status).toBe(JobStatus.COMPLETED);
      expect(job.result).toEqual({ ok: true });
    });

    it('throws ResourceNotFoundException when job does not exist', async () => {
      queueMock.getJob.mockResolvedValue(null);
      await expect(jobsService.getJob('missing')).rejects.toThrow(ResourceNotFoundException);
    });
  });

  describe('listJobs', () => {
    it('fetches bounded window and resolves states in batch for the page slice', async () => {
      const j1 = createMockBullJob({ id: 'j1', getState: jest.fn().mockResolvedValue('waiting') });
      const j2 = createMockBullJob({ id: 'j2', getState: jest.fn().mockResolvedValue('completed') });
      queueMock.getJobCounts.mockResolvedValue({ waiting: 1, active: 0, delayed: 0, completed: 1, failed: 0 });
      queueMock.getJobs.mockResolvedValue([j1, j2]);

      const result = await jobsService.listJobs({ page: 1, limit: 10 });
      expect(result.total).toBe(2);
      expect(result.items).toHaveLength(2);
      expect(result.items[0].status).toBe(JobStatus.QUEUED);
      expect(result.items[1].status).toBe(JobStatus.COMPLETED);
      expect(queueMock.getJobs).toHaveBeenCalledWith(['waiting', 'active', 'delayed', 'completed', 'failed'], 0, 9, false);
    });

    it('returns empty items without scanning when page exceeds JOBS_LIST_WINDOW_LIMIT', async () => {
      queueMock.getJobCounts.mockResolvedValue({ completed: 500 });
      const result = await jobsService.listJobs({
        status: JobStatus.COMPLETED,
        page: Math.ceil(JOBS_LIST_WINDOW_LIMIT / 10) + 1,
        limit: 10,
      });

      expect(result.items).toEqual([]);
      expect(result.total).toBe(500);
      expect(queueMock.getJobs).not.toHaveBeenCalled();
    });
  });

  describe('getQueueHealth', () => {
    it('returns healthy status with counts when Redis ping succeeds', async () => {
      queueMock.getJobCounts.mockResolvedValue({ waiting: 0, active: 0, completed: 3, failed: 0, delayed: 0 });
      const health = await jobsService.getQueueHealth();
      expect(health.status).toBe('healthy');
      expect(health.counts).toEqual({ waiting: 0, active: 0, completed: 3, failed: 0, delayed: 0 });
    });
  });
});
