import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import {
  EMAIL_QUEUE_CONNECTION_TOKEN,
  EMAIL_QUEUE_TOKEN,
  EMAIL_REMOVE_ON_COMPLETE,
  EMAIL_REMOVE_ON_FAIL,
  type EmailSendPayload,
} from './email.constants';
import type { ManagedBullMQConnection } from '../../jobs/bullmq.connection';
import { EmailDispatcher } from './email.dispatcher';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly frontendUrl: string;
  private readonly nodeEnv: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly emailDispatcher: EmailDispatcher,
    @Optional() @Inject(EMAIL_QUEUE_TOKEN) private readonly emailQueue?: Queue<EmailSendPayload>,
    @Optional()
    @Inject(EMAIL_QUEUE_CONNECTION_TOKEN)
    private readonly managedConnection?: ManagedBullMQConnection | null,
  ) {
    this.nodeEnv = this.configService.get<string>('nodeEnv') || 'development';
    this.frontendUrl = (this.configService.get<string>('frontendUrl') || 'http://localhost:3000').replace(/\/+$/, '');
  }

  async sendVerificationEmail(to: string, fullName: string, token: string): Promise<void> {
    const link = `${this.frontendUrl}/auth/verify-email?token=${encodeURIComponent(token)}`;
    await this.enqueueOrSend({
      to,
      subject: 'Verify your email address',
      text: `Hello ${fullName},\n\nPlease verify your email address by opening the link below:\n${link}\n\nIf you did not create an account, you can safely ignore this email.`,
      html: `<p>Hello ${escapeHtml(fullName)},</p><p>Please verify your email address by clicking the link below:</p><p><a href="${link}">Verify email</a></p><p>If you did not create an account, you can safely ignore this email.</p>`,
      logLink: link,
      kind: 'verification',
    });
  }

  async sendPasswordResetEmail(to: string, fullName: string, token: string): Promise<void> {
    const link = `${this.frontendUrl}/auth/reset-password?token=${encodeURIComponent(token)}`;
    await this.enqueueOrSend({
      to,
      subject: 'Reset your password',
      text: `Hello ${fullName},\n\nYou requested a password reset. Use the link below to set a new password:\n${link}\n\nIf you did not request this, you can safely ignore this email.`,
      html: `<p>Hello ${escapeHtml(fullName)},</p><p>You requested a password reset. Click the link below to set a new password:</p><p><a href="${link}">Reset password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
      logLink: link,
      kind: 'reset',
    });
  }

  async sendInvitationEmail(to: string, fullName: string, token: string): Promise<void> {
    const link = `${this.frontendUrl}/auth/set-password?token=${encodeURIComponent(token)}`;
    await this.enqueueOrSend({
      to,
      subject: 'You have been invited — set your password',
      text: `Hello ${fullName},\n\nAn account has been created for you. Set your password using the link below:\n${link}\n\nThis link expires automatically for your security.`,
      html: `<p>Hello ${escapeHtml(fullName)},</p><p>An account has been created for you. Click the link below to set your password:</p><p><a href="${link}">Set your password</a></p><p>This link expires automatically for your security.</p>`,
      logLink: link,
      kind: 'invitation',
    });
  }

  async sendExistingAccountNotice(to: string, fullName: string): Promise<void> {
    const loginLink = `${this.frontendUrl}/auth/sign-in`;
    await this.enqueueOrSend({
      to,
      subject: 'Account sign-up attempt',
      text: `Hello ${fullName},\n\nSomeone attempted to sign up with this email address, which already has an account. You can sign in at:\n${loginLink}\n\nIf you forgot your password, you can request a password reset.`,
      html: `<p>Hello ${escapeHtml(fullName)},</p><p>Someone attempted to sign up with this email address, which already has an account. You can <a href="${loginLink}">sign in</a> or request a password reset.</p>`,
      logLink: loginLink,
      kind: 'notice',
    });
  }

  async getQueueHealth(): Promise<{ status: 'healthy' | 'unhealthy'; counts?: Record<string, number>; error?: string }> {
    if (!this.emailQueue) {
      return { status: 'unhealthy', error: 'Email queue not initialized' };
    }
    try {
      if (this.managedConnection) {
        await this.managedConnection.connection.ping();
      }
      const counts = await this.emailQueue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed');
      return { status: 'healthy', counts };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  private async enqueueOrSend(payload: EmailSendPayload): Promise<void> {
    if (this.nodeEnv === 'test' || !this.emailQueue) {
      try {
        await this.emailDispatcher.dispatch(payload);
      } catch (error) {
        this.logger.error(
          `Direct email dispatch failed for ${payload.to}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      return;
    }

    try {
      await this.emailQueue.add(payload.kind || 'generic', payload, {
        removeOnComplete: EMAIL_REMOVE_ON_COMPLETE,
        removeOnFail: EMAIL_REMOVE_ON_FAIL,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to enqueue email "${payload.subject}" to ${payload.to}: ${message}`);
      if (this.nodeEnv === 'development') {
        await this.emailDispatcher.dispatch(payload).catch((dispatchErr) => {
          this.logger.error(
            `Fallback email dispatch failed: ${dispatchErr instanceof Error ? dispatchErr.message : String(dispatchErr)}`,
          );
        });
      }
    }
  }
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
