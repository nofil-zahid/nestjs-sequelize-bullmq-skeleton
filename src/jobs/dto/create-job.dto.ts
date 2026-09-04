import { z } from 'zod';
import { JobStatus } from '../../common/constants/status.constant';

export const createJobSchema = z.object({
  name: z.string().min(1, 'Job name is required'),
  data: z.record(z.string(), z.any()).optional().default({}),
  delayMs: z.number().optional().default(0),
  maxAttempts: z.number().min(1).max(5).optional().default(3),
});

export class CreateJobDto {
  static schema = createJobSchema;
  name!: string;
  data?: Record<string, any>;
  delayMs?: number;
  maxAttempts?: number;
}

export const jobQuerySchema = z.object({
  status: z.nativeEnum(JobStatus).optional(),
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(50).optional().default(10),
});

export class JobQueryDto {
  static schema = jobQuerySchema;
  status?: JobStatus;
  page?: number;
  limit?: number;
}
