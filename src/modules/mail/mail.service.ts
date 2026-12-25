import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type { SmtpConfig } from '../../config/configuration';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly fromAddress: string;
  private readonly frontendUrl: string;
  private readonly isProduction: boolean;

  constructor(private readonly configService: ConfigService) {
    const smtp = this.configService.get<SmtpConfig>('smtp');
    this.isProduction = this.configService.get<string>('nodeEnv') === 'production';
    this.fromAddress = smtp?.from || 'noreply@example.com';
    this.frontendUrl = (this.configService.get<string>('frontendUrl') || 'http://localhost:3000').replace(/\/+$/, '');

    if (smtp?.host) {
      this.transporter = nodemailer.createTransport({
        host: smtp.host,
        port: smtp.port || 587,
        secure: smtp.secure ?? false,
        ...(smtp.user
          ? {
              auth: {
                user: smtp.user,
                pass: smtp.pass,
              },
            }
          : {}),
      });
    } else {
      this.transporter = null;
      if (this.isProduction) {
        this.logger.warn('SMTP_HOST is not configured in production; emails will fail to send.');
      } else {
        this.logger.log('SMTP_HOST is not configured; auth emails and links will be logged.');
      }
    }
  }

  async sendVerificationEmail(to: string, fullName: string, token: string): Promise<void> {
    const link = `${this.frontendUrl}/auth/verify-email?token=${encodeURIComponent(token)}`;
    await this.sendEmail({
      to,
      subject: 'Verify your email address',
      text: `Hello ${fullName},\n\nPlease verify your email address by opening the link below:\n${link}\n\nIf you did not create an account, you can safely ignore this email.`,
      html: `<p>Hello ${escapeHtml(fullName)},</p><p>Please verify your email address by clicking the link below:</p><p><a href="${link}">Verify email</a></p><p>If you did not create an account, you can safely ignore this email.</p>`,
      logLink: link,
    });
  }

  async sendPasswordResetEmail(to: string, fullName: string, token: string): Promise<void> {
    const link = `${this.frontendUrl}/auth/reset-password?token=${encodeURIComponent(token)}`;
    await this.sendEmail({
      to,
      subject: 'Reset your password',
      text: `Hello ${fullName},\n\nYou requested a password reset. Use the link below to set a new password:\n${link}\n\nIf you did not request this, you can safely ignore this email.`,
      html: `<p>Hello ${escapeHtml(fullName)},</p><p>You requested a password reset. Click the link below to set a new password:</p><p><a href="${link}">Reset password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
      logLink: link,
    });
  }

  async sendInvitationEmail(to: string, fullName: string, token: string): Promise<void> {
    const link = `${this.frontendUrl}/auth/set-password?token=${encodeURIComponent(token)}`;
    await this.sendEmail({
      to,
      subject: 'You have been invited — set your password',
      text: `Hello ${fullName},\n\nAn account has been created for you. Set your password using the link below:\n${link}\n\nThis link expires automatically for your security.`,
      html: `<p>Hello ${escapeHtml(fullName)},</p><p>An account has been created for you. Click the link below to set your password:</p><p><a href="${link}">Set your password</a></p><p>This link expires automatically for your security.</p>`,
      logLink: link,
    });
  }

  async sendExistingAccountNotice(to: string, fullName: string): Promise<void> {
    const loginLink = `${this.frontendUrl}/auth/sign-in`;
    await this.sendEmail({
      to,
      subject: 'Account sign-up attempt',
      text: `Hello ${fullName},\n\nSomeone attempted to sign up with this email address, which already has an account. You can sign in at:\n${loginLink}\n\nIf you forgot your password, you can request a password reset.`,
      html: `<p>Hello ${escapeHtml(fullName)},</p><p>Someone attempted to sign up with this email address, which already has an account. You can <a href="${loginLink}">sign in</a> or request a password reset.</p>`,
      logLink: loginLink,
    });
  }

  private async sendEmail(params: { to: string; subject: string; text: string; html: string; logLink?: string }): Promise<void> {
    if (!this.transporter) {
      if (this.isProduction) {
        this.logger.error(`Failed to send email "${params.subject}" to ${params.to}: SMTP is not configured.`);
        return;
      }
      this.logger.log(
        `[DEV MAIL] To: ${params.to} | Subject: ${params.subject}${params.logLink ? ` | Link: ${params.logLink}` : ''}`,
      );
      return;
    }

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: params.to,
        subject: params.subject,
        text: params.text,
        html: params.html,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to send email "${params.subject}" to ${params.to}: ${message}`);
    }
  }
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
