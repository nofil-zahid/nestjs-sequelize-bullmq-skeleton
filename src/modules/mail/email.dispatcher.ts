import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EmailConfig } from '../../config/configuration';
import type { EmailSendPayload } from './email.constants';
import { SmtpEmailProvider } from './providers/smtp-email.provider';
import { BrevoEmailProvider } from './providers/brevo-email.provider';

export function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

@Injectable()
export class EmailDispatcher {
  private readonly logger = new Logger(EmailDispatcher.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly smtpProvider: SmtpEmailProvider,
    private readonly brevoProvider: BrevoEmailProvider,
  ) {}

  async dispatch(payload: EmailSendPayload): Promise<void> {
    const nodeEnv = this.configService.get<string>('nodeEnv') || 'development';
    const emailConfig = this.configService.get<EmailConfig>('email');
    const providerType = emailConfig?.provider || 'smtp';
    const text = payload.text?.trim() || htmlToPlainText(payload.html);
    const enrichedPayload = { ...payload, text };

    if (nodeEnv === 'development') {
      this.logDevEmail(enrichedPayload);
    }

    if (providerType === 'brevo') {
      await this.brevoProvider.send(enrichedPayload);
      return;
    }

    if (!this.smtpProvider.isConfigured() && nodeEnv === 'development') {
      this.logger.log(`[DEV MAIL] SMTP_HOST not configured; skipping network send to ${payload.to}`);
      return;
    }

    await this.smtpProvider.send(enrichedPayload);
  }

  private logDevEmail(payload: EmailSendPayload): void {
    const linkSuffix = payload.logLink ? ` | Link: ${payload.logLink}` : '';
    this.logger.log(`[DEV MAIL] To: ${payload.to} | Subject: ${payload.subject}${linkSuffix}`);
  }
}
