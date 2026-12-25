import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnrecoverableError } from 'bullmq';
import { MailService } from '../../src/modules/mail/mail.service';
import { EmailDispatcher, htmlToPlainText } from '../../src/modules/mail/email.dispatcher';
import { EmailWorker } from '../../src/modules/mail/email.worker';
import { SmtpEmailProvider } from '../../src/modules/mail/providers/smtp-email.provider';
import { BrevoEmailProvider } from '../../src/modules/mail/providers/brevo-email.provider';
import { EMAIL_REMOVE_ON_COMPLETE, EMAIL_REMOVE_ON_FAIL, SmtpAuthError } from '../../src/modules/mail/email.constants';

function makeConfig(values: Record<string, any>): ConfigService {
  return {
    get: jest.fn().mockImplementation((key: string) => values[key]),
  } as unknown as ConfigService;
}

describe('Email Pipeline (Unit)', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('htmlToPlainText', () => {
    it('generates clean plain text from html', () => {
      const text = htmlToPlainText('<p>Hello <strong>World</strong>,</p><p>Click <a href="https://x.test">here</a>.</p>');
      expect(text).toBe('Hello World,\nClick here.');
    });
  });

  describe('SmtpEmailProvider', () => {
    it('does not throw during construction when SMTP credentials are missing', () => {
      const provider = new SmtpEmailProvider(
        makeConfig({ smtp: { host: '', port: 587, secure: false, user: '', pass: '', from: '' } }),
      );
      expect(provider.isConfigured()).toBe(false);
    });

    it('throws SmtpAuthError at send time when SMTP_HOST is missing or Gmail App Password is invalid', async () => {
      const missingProvider = new SmtpEmailProvider(
        makeConfig({ smtp: { host: '', port: 587, secure: false, user: '', pass: '', from: '' } }),
      );
      await expect(missingProvider.send({ to: 'a@b.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' })).rejects.toThrow(
        SmtpAuthError,
      );

      const badGmailProvider = new SmtpEmailProvider(
        makeConfig({
          smtp: { host: 'smtp.gmail.com', port: 587, secure: false, user: 'me@gmail.com', pass: 'short', from: 'me@gmail.com' },
        }),
      );
      await expect(badGmailProvider.send({ to: 'a@b.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' })).rejects.toThrow(
        SmtpAuthError,
      );
    });
  });

  describe('BrevoEmailProvider', () => {
    it('throws SmtpAuthError when BREVO_API_KEY is missing', async () => {
      const provider = new BrevoEmailProvider(
        makeConfig({ email: { provider: 'brevo', brevoApiKey: '' }, smtp: { from: 'noreply@example.com' } }),
      );
      await expect(provider.send({ to: 'a@b.com', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi' })).rejects.toThrow(SmtpAuthError);
    });
  });

  describe('EmailDispatcher', () => {
    it('generates text fallback and never logs token links in production', async () => {
      const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
      const sendSpy = jest.fn().mockResolvedValue(undefined);
      const smtpMock = {
        isConfigured: jest.fn().mockReturnValue(true),
        send: sendSpy,
      } as unknown as SmtpEmailProvider;
      const brevoMock = {
        isConfigured: jest.fn().mockReturnValue(false),
        send: jest.fn(),
      } as unknown as BrevoEmailProvider;

      const dispatcher = new EmailDispatcher(
        makeConfig({ nodeEnv: 'production', email: { provider: 'smtp', brevoApiKey: '' } }),
        smtpMock,
        brevoMock,
      );

      await dispatcher.dispatch({
        to: 'user@example.com',
        subject: 'Reset password',
        html: '<p>Reset link</p>',
        logLink: 'https://app.example.com/auth/reset-password?token=SECRET_TOKEN',
      });

      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          text: 'Reset link',
          html: '<p>Reset link</p>',
        }),
      );
      expect(logSpy).not.toHaveBeenCalled();
    });

    it('logs dev link via Nest Logger in development', async () => {
      const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
      const smtpMock = { isConfigured: jest.fn().mockReturnValue(false), send: jest.fn() } as unknown as SmtpEmailProvider;
      const brevoMock = { isConfigured: jest.fn().mockReturnValue(false), send: jest.fn() } as unknown as BrevoEmailProvider;

      const dispatcher = new EmailDispatcher(
        makeConfig({ nodeEnv: 'development', email: { provider: 'smtp', brevoApiKey: '' } }),
        smtpMock,
        brevoMock,
      );

      await dispatcher.dispatch({
        to: 'user@example.com',
        subject: 'Verify email',
        html: '<p>Verify</p>',
        logLink: 'http://localhost:3000/auth/verify-email?token=DEV_TOKEN',
      });

      expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('DEV_TOKEN'));
    });
  });

  describe('EmailWorker', () => {
    it('maps SmtpAuthError to UnrecoverableError', async () => {
      const dispatcherMock = {
        dispatch: jest.fn().mockRejectedValue(new SmtpAuthError('Bad SMTP credentials')),
      } as unknown as EmailDispatcher;

      const worker = new EmailWorker(makeConfig({ nodeEnv: 'test', workersEnabled: false }), dispatcherMock);
      await expect(worker.processJob({ id: '1', data: { to: 'a@b.com', subject: 'Hi', html: '<p>Hi</p>' } })).rejects.toThrow(
        UnrecoverableError,
      );
    });
  });

  describe('MailService', () => {
    it('enqueues onto BullMQ email queue in non-test env', async () => {
      const queueMock = { add: jest.fn().mockResolvedValue({ id: '1' }) };
      const dispatchSpy = jest.fn();
      const dispatcherMock = { dispatch: dispatchSpy } as unknown as EmailDispatcher;

      const service = new MailService(
        makeConfig({ nodeEnv: 'development', frontendUrl: 'http://localhost:3000' }),
        dispatcherMock,
        queueMock as any,
      );

      await service.sendVerificationEmail('user@example.com', 'User', 'tok123');
      expect(queueMock.add).toHaveBeenCalledWith(
        'verification',
        expect.objectContaining({ to: 'user@example.com', kind: 'verification' }),
        expect.objectContaining({
          removeOnComplete: EMAIL_REMOVE_ON_COMPLETE,
          removeOnFail: EMAIL_REMOVE_ON_FAIL,
        }),
      );
      expect(dispatchSpy).not.toHaveBeenCalled();
    });

    it('bypasses BullMQ queue and dispatches directly in test env', async () => {
      const queueMock = { add: jest.fn() };
      const dispatchSpy = jest.fn().mockResolvedValue(undefined);
      const dispatcherMock = { dispatch: dispatchSpy } as unknown as EmailDispatcher;

      const service = new MailService(
        makeConfig({ nodeEnv: 'test', frontendUrl: 'http://localhost:3000' }),
        dispatcherMock,
        queueMock as any,
      );

      await service.sendPasswordResetEmail('user@example.com', 'User', 'reset123');
      expect(queueMock.add).not.toHaveBeenCalled();
      expect(dispatchSpy).toHaveBeenCalledWith(expect.objectContaining({ to: 'user@example.com', kind: 'reset' }));
    });
  });
});
