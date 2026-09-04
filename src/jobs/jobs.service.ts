import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService, JobRecord } from '../database/database.service';
import { CreateJobDto, JobQueryDto } from './dto/create-job.dto';
import { JobStatus } from '../common/constants/status.constant';
import { ResourceNotFoundException } from '../common/exceptions/app.exception';

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(private readonly db: DatabaseService) {}

  async enqueue(dto: CreateJobDto): Promise<JobRecord> {
    const job = await this.db.createJob({
      name: dto.name,
      data: dto.data || {},
      maxAttempts: dto.maxAttempts,
    });

    this.logger.log(`Job enqueued: ${job.name} [${job.id}]`);

    // Asynchronously dispatch the job processor with unreferenced timer
    const delay = dto.delayMs || 0;
    const timer = setTimeout(() => {
      void this.processJob(job.id).catch((err: Error) => {
        this.logger.error(`Error processing job ${job.id}: ${err.message}`);
      });
    }, delay);

    if (timer && typeof timer.unref === 'function') {
      timer.unref();
    }

    return job;
  }

  async getJob(id: string): Promise<JobRecord> {
    const job = await this.db.findJobById(id);
    if (!job) {
      throw new ResourceNotFoundException('Job', id);
    }
    return job;
  }

  async listJobs(query: JobQueryDto) {
    return this.db.listJobs(query);
  }

  private async processJob(jobId: string) {
    const job = await this.db.findJobById(jobId);
    if (!job) return;

    await this.db.updateJob(jobId, {
      status: JobStatus.PROCESSING,
      progress: 10,
      attempts: job.attempts + 1,
    });

    try {
      this.logger.log(`Processing job ${job.name} [${jobId}] attempt ${job.attempts + 1}...`);

      // Simulated background work with progressive updates
      await new Promise((resolve) => setTimeout(resolve, 300));
      await this.db.updateJob(jobId, { progress: 50 });

      await new Promise((resolve) => setTimeout(resolve, 300));

      const result = {
        message: `Job '${job.name}' executed successfully`,
        processedAt: new Date().toISOString(),
        payload: job.data,
      };

      await this.db.updateJob(jobId, {
        status: JobStatus.COMPLETED,
        progress: 100,
        result,
        completedAt: new Date(),
      });

      this.logger.log(`Job completed: ${job.name} [${jobId}]`);
    } catch (err: any) {
      this.logger.error(`Job failed: ${job.name} [${jobId}] - ${err.message}`);

      const shouldRetry = job.attempts + 1 < job.maxAttempts;
      await this.db.updateJob(jobId, {
        status: shouldRetry ? JobStatus.QUEUED : JobStatus.FAILED,
        error: err.message,
      });

      if (shouldRetry) {
        const retryTimer = setTimeout(() => {
          void this.processJob(jobId);
        }, 1000);
        if (retryTimer && typeof retryTimer.unref === 'function') {
          retryTimer.unref();
        }
      }
    }
  }
}
