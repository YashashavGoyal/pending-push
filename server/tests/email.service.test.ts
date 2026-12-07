import { describe, it, expect, afterEach, vi } from 'vitest';
import nodemailer, { type Transporter } from 'nodemailer';
import { EmailService } from '../src/services/email.service.js';
import { config } from '../src/config/env.js';

describe('EmailService', () => {
  const originalProvider = config.email.provider;
  const originalSmtp = { ...config.email.smtp };
  const originalFrom = config.email.from;

  afterEach(() => {
    config.email.provider = originalProvider;
    config.email.smtp = { ...originalSmtp };
    config.email.from = originalFrom;
    vi.restoreAllMocks();
  });

  it('queues messages in the in-memory outbox in dev mode', async () => {
    config.email.provider = 'dev';
    const service = new EmailService();

    const result = await service.sendPasswordResetEmail({
      to: 'reader@example.com',
      username: 'reader',
      resetUrl: 'http://localhost:5173/reset-password?token=abc',
    });

    expect(result.delivered).toBe(true);
    expect(result.provider).toBe('dev');
    expect(service.outbox).toHaveLength(1);
    expect(service.outbox[0].to).toBe('reader@example.com');
  });

  it('dispatches via nodemailer transporter when provider is smtp', async () => {
    config.email.provider = 'smtp';
    config.email.smtp.host = 'smtp.example.com';
    config.email.from = 'Blog <no-reply@example.com>';

    const sendMail = vi.fn().mockResolvedValue({ messageId: '<smtp-msg-1@example.com>' });
    const mockTransporter = { sendMail } as unknown as Transporter;
    const service = new EmailService({ transporter: mockTransporter });

    const result = await service.sendEmail({
      to: 'user@example.com',
      subject: 'Hello via SMTP',
      text: 'Plain text',
      html: '<p>HTML</p>',
      category: 'transactional',
    });

    expect(result).toEqual({
      delivered: true,
      provider: 'smtp',
      messageId: '<smtp-msg-1@example.com>',
    });
    expect(sendMail).toHaveBeenCalledOnce();
    expect(sendMail).toHaveBeenCalledWith({
      from: 'Blog <no-reply@example.com>',
      to: 'user@example.com',
      subject: 'Hello via SMTP',
      text: 'Plain text',
      html: '<p>HTML</p>',
    });
  });

  it('creates a nodemailer transporter with timeouts and auth from config', async () => {
    config.email.provider = 'smtp';
    config.email.smtp = {
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      user: 'sender@gmail.com',
      pass: 'app-pass',
    };

    const sendMail = vi.fn().mockResolvedValue({ messageId: '<created-1@gmail.com>' });
    const createTransportSpy = vi
      .spyOn(nodemailer, 'createTransport')
      .mockReturnValue({ sendMail } as unknown as Transporter);

    const service = new EmailService();
    const result = await service.sendEmail({
      to: 'user@example.com',
      subject: 'Config test',
      text: 'Hi',
      html: '<p>Hi</p>',
    });

    expect(result).toEqual({
      delivered: true,
      provider: 'smtp',
      messageId: '<created-1@gmail.com>',
    });
    expect(createTransportSpy).toHaveBeenCalledWith({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      auth: { user: 'sender@gmail.com', pass: 'app-pass' },
    });
  });
});
