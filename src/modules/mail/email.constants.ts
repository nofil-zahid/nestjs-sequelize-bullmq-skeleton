export const EMAIL_QUEUE_NAME = 'email';
export const EMAIL_QUEUE_TOKEN = 'EMAIL_QUEUE';
export const EMAIL_QUEUE_CONNECTION_TOKEN = 'EMAIL_QUEUE_CONNECTION';

export const EMAIL_REMOVE_ON_COMPLETE = {
  age: 86_400, // 24 hours
  count: 1000,
} as const;

export const EMAIL_REMOVE_ON_FAIL = {
  age: 604_800, // 7 days
  count: 5000,
} as const;

export class SmtpAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SmtpAuthError';
  }
}

export interface EmailSendPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
  logLink?: string;
  kind?: 'verification' | 'reset' | 'invitation' | 'notice' | 'generic';
}
