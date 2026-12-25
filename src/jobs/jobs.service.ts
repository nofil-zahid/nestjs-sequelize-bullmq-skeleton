import { Inject, Injectable, Logger, Optional, ServiceUnavailableException } from '@nestjs/common';
import type { Job, JobType, Queue } from 'bullmq';
import { JobStatus } from '../common/constants/status.constant';
import { ResourceNotFoundException } from '../common/exceptions/app.exception';
import { CreateJobDto, JobQueryDto } from './dto/create-job.dto';
import {
  JOBS_LIST_WINDOW_LIMIT,
  JOBS_QUEUE_CONNECTION_TOKEN,
  JOBS_QUEUE_TOKEN,
  JOBS_REMOVE_ON_COMPLETE,
  JOBS_REMOVE_ON_FAIL,
} from './jobs.constants';
import type { ManagedBullMQConnection } from './bullmq.connection';
import { JobItem } from './types/job.interface';

const DEFAULT_LIST_TYPES: JobType[] = ['waiting', 'active', 'delayed', 'completed', 'failed'];

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);

  constructor(
    @Optional() @Inject(JOBS_QUEUE_TOKEN) private readonly queue?: Queue,
    @Optional() @Inject(JOBS_QUEUE_CONNECTION_TOKEN) private readonly managedConnection?: ManagedBullMQConnection | null,
  ) {}

  async enqueue(dto: CreateJobDto): Promise<JobItem> {
    const queue = this.requireQueue();
    const maxAttempts = dto.maxAttempts ?? 3;

    const job = await queue.add(dto.name, dto.data || {}, {
      delay: dto.delayMs || 0,
      attempts: maxAttempts,
      backoff: {
        type: 'exponential',
        delay: 1000,
      },
      removeOnComplete: JOBS_REMOVE_ON_COMPLETE,
      removeOnFail: JOBS_REMOVE_ON_FAIL,
    });

    this.logger.log(`Job enqueued: ${job.name} [${job.id}]`);
    return this.mapJobToItem(job, JobStatus.QUEUED);
  }

  async getJob(id: string): Promise<JobItem> {
    const queue = this.requireQueue();
    const job = await queue.getJob(id);

    if (!job) {
      throw new ResourceNotFoundException('Job', id);
    }

    const state = await job.getState();
    return this.mapJobToItem(job, this.mapBullStateToJobStatus(state));
  }

  async listJobs(query: JobQueryDto): Promise<{
    items: JobItem[];
    total: number;
    page: number;
    limit: number;
  }> {
    const queue = this.requireQueue();
    const page = Number(query.page) > 0 ? Number(query.page) : 1;
    const limit = Number(query.limit) > 0 ? Math.min(Number(query.limit), 50) : 10;
    const targetTypes = this.mapStatusToBullTypes(query.status);

    const counts = await queue.getJobCounts(...targetTypes);
    const total = targetTypes.reduce((sum, type) => sum + (counts[type] || 0), 0);

    const start = (page - 1) * limit;
    if (start >= JOBS_LIST_WINDOW_LIMIT || total === 0) {
      return { items: [], total, page, limit };
    }

    const end = Math.min(start + limit - 1, JOBS_LIST_WINDOW_LIMIT - 1);
    const jobs = await queue.getJobs(targetTypes, start, end, false);
    const states = await Promise.all(jobs.map((job) => job.getState()));

    const items = jobs.map((job, idx) => this.mapJobToItem(job, this.mapBullStateToJobStatus(states[idx])));
    return { items, total, page, limit };
  }

  async getQueueHealth(): Promise<{
    status: 'healthy' | 'unhealthy';
    counts?: Record<string, number>;
    error?: string;
  }> {
    if (!this.queue) {
      return { status: 'unhealthy', error: 'Jobs queue not initialized' };
    }

    try {
      if (this.managedConnection) {
        await this.managedConnection.connection.ping();
      }
      const counts = await this.queue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed');
      return { status: 'healthy', counts };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  private requireQueue(): Queue {
    if (!this.queue) {
      throw new ServiceUnavailableException('Job queue is unavailable');
    }
    return this.queue;
  }

  private mapStatusToBullTypes(status?: JobStatus): JobType[] {
    switch (status) {
      case JobStatus.QUEUED:
        return ['waiting', 'delayed'];
      case JobStatus.PROCESSING:
        return ['active'];
      case JobStatus.COMPLETED:
        return ['completed'];
      case JobStatus.FAILED:
        return ['failed'];
      default:
        return DEFAULT_LIST_TYPES;
    }
  }

  private mapBullStateToJobStatus(state: string): JobStatus {
    switch (state) {
      case 'active':
        return JobStatus.PROCESSING;
      case 'completed':
        return JobStatus.COMPLETED;
      case 'failed':
        return JobStatus.FAILED;
      default:
        return JobStatus.QUEUED;
    }
  }

  private mapJobToItem(job: Job, status: JobStatus): JobItem {
    const createdAt = new Date(job.timestamp || Date.now());
    const updatedAt = new Date(job.finishedOn || job.processedOn || job.timestamp || Date.now());

    return {
      id: String(job.id ?? ''),
      name: job.name,
      data: job.data,
      status,
      result: job.returnvalue,
      error: job.failedReason || undefined,
      progress: typeof job.progress === 'number' ? job.progress : status === JobStatus.COMPLETED ? 100 : 0,
      attempts: job.attemptsMade || 0,
      maxAttempts: job.opts?.attempts || 3,
      createdAt,
      updatedAt,
      ...(job.finishedOn ? { completedAt: new Date(job.finishedOn) } : {}),
    };
  }
}
