import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type { SmtpConfig } from '../../../config/configuration';
import { SmtpAuthError, type EmailSendPayload } from '../email.constants';

@Injectable()
export class SmtpEmailProvider {
  private transporter: Transporter | null = null;

  constructor(private readonly configService: ConfigService) {}

  isConfigured(): boolean {
    const smtp = this.configService.get<SmtpConfig>('smtp');
    return Boolean(smtp?.host?.trim());
  }

  async send(payload: EmailSendPayload & { text: string }): Promise<void> {
    const smtp = this.configService.get<SmtpConfig>('smtp');
    this.validateSmtpConfig(smtp);

    const transporter = this.getOrCreateTransporter(smtp!);

    try {
      await transporter.sendMail({
        from: smtp!.from || 'noreply@example.com',
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      });
    } catch (error: any) {
      if (error?.code === 'EAUTH' || error?.responseCode === 535) {
        throw new SmtpAuthError(`SMTP authentication failed: ${error.message || 'Invalid credentials'}`);
      }
      throw error;
    }
  }

  private validateSmtpConfig(smtp?: SmtpConfig): void {
    if (!smtp || !smtp.host.trim()) {
      throw new SmtpAuthError('SMTP_HOST is not configured');
    }

    const host = smtp.host.trim().toLowerCase();
    if (host === 'smtp.gmail.com') {
      if (!smtp.user.trim() || !smtp.pass) {
        throw new SmtpAuthError('Gmail SMTP requires SMTP_USER and a 16-character App Password');
      }
      if (!/^[A-Za-z0-9]{16}$/.test(smtp.pass)) {
        throw new SmtpAuthError('Gmail SMTP_PASS must be a 16-character App Password (no spaces)');
      }
    }
  }

  private getOrCreateTransporter(smtp: SmtpConfig): Transporter {
    if (this.transporter) {
      return this.transporter;
    }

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

    return this.transporter;
  }
}
