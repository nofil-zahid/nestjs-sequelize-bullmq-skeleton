import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { EmailConfig, SmtpConfig } from '../../../config/configuration';
import { SmtpAuthError, type EmailSendPayload } from '../email.constants';

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

@Injectable()
export class BrevoEmailProvider {
  constructor(private readonly configService: ConfigService) {}

  isConfigured(): boolean {
    const emailConfig = this.configService.get<EmailConfig>('email');
    return Boolean(emailConfig?.brevoApiKey?.trim());
  }

  async send(payload: EmailSendPayload & { text: string }): Promise<void> {
    const emailConfig = this.configService.get<EmailConfig>('email');
    const apiKey = emailConfig?.brevoApiKey?.trim();

    if (!apiKey) {
      throw new SmtpAuthError('BREVO_API_KEY is required when EMAIL_PROVIDER=brevo');
    }

    const smtpConfig = this.configService.get<SmtpConfig>('smtp');
    const fromEmail = smtpConfig?.from || 'noreply@example.com';

    const response = await fetch(BREVO_API_URL, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        sender: { email: fromEmail },
        to: [{ email: payload.to }],
        subject: payload.subject,
        htmlContent: payload.html,
        textContent: payload.text,
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      if (response.status === 401 || response.status === 403) {
        throw new SmtpAuthError(`Brevo authentication failed (${response.status}): ${errorBody}`);
      }
      throw new Error(`Brevo API error (${response.status}): ${errorBody}`);
    }
  }
}
