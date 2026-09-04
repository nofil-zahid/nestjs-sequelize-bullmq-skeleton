import { Test, TestingModule } from '@nestjs/testing';
import { JobsService } from './jobs.service';
import { DatabaseService } from '../database/database.service';

describe('JobsService', () => {
  let jobsService: JobsService;
  let dbService: DatabaseService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [JobsService, DatabaseService],
    }).compile();

    jobsService = module.get<JobsService>(JobsService);
    dbService = module.get<DatabaseService>(DatabaseService);
    await dbService.onModuleInit();
  });

  it('should be defined', () => {
    expect(jobsService).toBeDefined();
  });

  describe('enqueue', () => {
    it('should enqueue a job and retrieve its status', async () => {
      const job = await jobsService.enqueue({
        name: 'test-job',
        data: { test: true },
      });

      expect(job.id).toBeDefined();
      expect(job.name).toBe('test-job');

      const retrieved = await jobsService.getJob(job.id);
      expect(retrieved.id).toBe(job.id);
    });
  });
});
