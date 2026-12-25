export const JOBS_QUEUE_NAME = 'app-jobs';
export const JOBS_QUEUE_TOKEN = 'JOBS_QUEUE';
export const JOBS_QUEUE_CONNECTION_TOKEN = 'JOBS_QUEUE_CONNECTION';

export const JOBS_REMOVE_ON_COMPLETE = {
  age: 86_400, // 24 hours
  count: 1000,
} as const;

export const JOBS_REMOVE_ON_FAIL = {
  age: 604_800, // 7 days
  count: 5000,
} as const;

export const JOBS_LIST_WINDOW_LIMIT = 200;
