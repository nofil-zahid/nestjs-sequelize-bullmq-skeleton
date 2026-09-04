import { JobStatus } from '../../common/constants/status.constant';

export interface JobItem {
  id: string;
  name: string;
  data: any;
  status: JobStatus;
  result?: any;
  error?: string;
  progress: number;
  attempts: number;
  maxAttempts: number;
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
}
