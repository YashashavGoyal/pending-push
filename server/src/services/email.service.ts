import nodemailer, { type Transporter } from 'nodemailer';
import { config } from '../config/env.js';

export type EmailCategory = 'security' | 'post' | 'transactional';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  category?: EmailCategory;
}

export interface EmailSendResult {
  delivered: boolean;
  provider: string;
  messageId?: string;
}

export interface PasswordResetEmailParams {
  to: string;
  username: string;
  resetUrl: string;
  expiresInMinutes?: number;
}

export interface SecurityAlertEmailParams {
  to: string;
  username: string;
  event: string;
  deviceName?: string | null;
  ipAddress?: string | null;
}

export interface PostDigestEmailParams {
  to: string;
  recipientName: string;
  postTitle: string;
  postUrl: string;
  authorName: string;
  summary?: string;
}

export interface IEmailService {
  sendEmail(message: EmailMessage): Promise<EmailSendResult>;
  sendPasswordResetEmail(params: PasswordResetEmailParams): Promise<EmailSendResult>;
  sendSecurityAlertEmail(params: SecurityAlertEmailParams): Promise<EmailSendResult>;
  sendPostNotificationEmail(params: PostDigestEmailParams): Promise<EmailSendResult>;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailServiceOptions {
  transporter?: Transporter;
}

export class EmailService implements IEmailService {
  /** In-memory outbox populated in dev/test mode for observability & test assertions. */
  public readonly outbox: EmailMessage[] = [];
  private smtpTransporter?: Transporter;

  constructor(options?: EmailServiceOptions) {
    this.smtpTransporter = options?.transporter;
  }

  private getSmtpTransporter(): Transporter {
    if (!this.smtpTransporter) {
      const { host, port, secure, user, pass } = config.email.smtp;
      this.smtpTransporter = nodemailer.createTransport({
        host,
        port,
        secure,
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
        ...(user && pass ? { auth: { user, pass } } : {}),
      });
    }
    return this.smtpTransporter;
  }

  public async sendEmail(message: EmailMessage): Promise<EmailSendResult> {
    const provider = config.email.provider;

    if (provider === 'smtp' && config.email.smtp.host) {
      const transporter = this.getSmtpTransporter();
      const info = await transporter.sendMail({
        from: config.email.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });

      return { delivered: true, provider: 'smtp', messageId: info.messageId };
    }

    if (provider === 'resend' && config.email.resendApiKey) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.email.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: config.email.from,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new Error(`Resend API error (${response.status}): ${errBody}`);
      }

      const data = (await response.json()) as { id?: string };
      return { delivered: true, provider: 'resend', messageId: data.id };
    }

    if (provider === 'webhook' && config.email.webhookUrl) {
      const response = await fetch(config.email.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(config.email.webhookSecret ? { 'X-Webhook-Secret': config.email.webhookSecret } : {}),
        },
        body: JSON.stringify({
          from: config.email.from,
          ...message,
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        throw new Error(`Email webhook failed (${response.status})`);
      }

      return { delivered: true, provider: 'webhook' };
    }

    // Development / test fallback outbox
    this.outbox.push(message);
    if (this.outbox.length > 50) {
      this.outbox.shift();
    }

    if (config.nodeEnv === 'development') {
      console.info(
        `[EmailService:dev] category=${message.category || 'transactional'} to=${message.to} subject="${message.subject}"\n${message.text}`
      );
    } else if (config.nodeEnv === 'production') {
      console.warn(
        `[EmailService] No external email provider configured (set SMTP_HOST, RESEND_API_KEY, or EMAIL_WEBHOOK_URL). Dropped/queued category=${message.category || 'transactional'}.`
      );
      return { delivered: false, provider: 'unconfigured' };
    }

    return { delivered: true, provider: 'dev', messageId: `dev-${Date.now()}` };
  }

  public async sendPasswordResetEmail(params: PasswordResetEmailParams): Promise<EmailSendResult> {
    const ttl = params.expiresInMinutes ?? 15;
    const safeUser = escapeHtml(params.username);
    const safeUrl = escapeHtml(params.resetUrl);

    return this.sendEmail({
      to: params.to,
      category: 'security',
      subject: 'Reset your Pending Push password',
      text: [
        `Hi ${params.username},`,
        '',
        `We received a request to reset your Pending Push password. Use the link below within ${ttl} minutes:`,
        params.resetUrl,
        '',
        'If you did not request this, you can safely ignore this email.',
      ].join('\n'),
      html: [
        `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111827;">`,
        `<h2 style="margin:0 0 12px;">Password Reset Request</h2>`,
        `<p>Hi <strong>${safeUser}</strong>,</p>`,
        `<p>We received a request to reset your Pending Push password. This link expires in ${ttl} minutes:</p>`,
        `<p style="margin:24px 0;"><a href="${safeUrl}" style="background:#ea580c;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700;">Reset Password</a></p>`,
        `<p style="font-size:13px;color:#6b7280;">If you did not request a password reset, no action is needed.</p>`,
        `</div>`,
      ].join(''),
    });
  }

  public async sendSecurityAlertEmail(params: SecurityAlertEmailParams): Promise<EmailSendResult> {
    const safeUser = escapeHtml(params.username);
    const safeEvent = escapeHtml(params.event);
    const deviceLine = params.deviceName ? `Device: ${params.deviceName}` : '';
    const ipLine = params.ipAddress ? `IP: ${params.ipAddress}` : '';
    const meta = [deviceLine, ipLine].filter(Boolean).join(' • ');

    return this.sendEmail({
      to: params.to,
      category: 'security',
      subject: `Security notice: ${params.event}`,
      text: [
        `Hi ${params.username},`,
        '',
        `Security update on your Pending Push account: ${params.event}`,
        meta ? `${meta}` : '',
        '',
        'If this was not you, revoke your active sessions immediately.',
      ]
        .filter(Boolean)
        .join('\n'),
      html: [
        `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111827;">`,
        `<h2 style="margin:0 0 12px;">Account Security Notice</h2>`,
        `<p>Hi <strong>${safeUser}</strong>,</p>`,
        `<p>${safeEvent}</p>`,
        meta ? `<p style="font-size:13px;color:#4b5563;">${escapeHtml(meta)}</p>` : '',
        `<p style="font-size:13px;color:#6b7280;">If you did not authorize this change, please review your active sessions right away.</p>`,
        `</div>`,
      ].join(''),
    });
  }

  public async sendPostNotificationEmail(params: PostDigestEmailParams): Promise<EmailSendResult> {
    const safeRecipient = escapeHtml(params.recipientName);
    const safeTitle = escapeHtml(params.postTitle);
    const safeAuthor = escapeHtml(params.authorName);
    const safeUrl = escapeHtml(params.postUrl);
    const safeSummary = params.summary ? escapeHtml(params.summary) : '';

    return this.sendEmail({
      to: params.to,
      category: 'post',
      subject: `${params.authorName} published: ${params.postTitle}`,
      text: [
        `Hi ${params.recipientName},`,
        '',
        `${params.authorName} published a new piece on Pending Push: "${params.postTitle}"`,
        params.summary || '',
        `Read it here: ${params.postUrl}`,
      ]
        .filter(Boolean)
        .join('\n'),
      html: [
        `<div style="font-family:sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111827;">`,
        `<p style="font-size:13px;color:#ea580c;font-weight:700;margin:0 0 8px;">NEW STORY FROM ${safeAuthor.toUpperCase()}</p>`,
        `<h2 style="margin:0 0 12px;">${safeTitle}</h2>`,
        `<p>Hi ${safeRecipient},</p>`,
        safeSummary ? `<p style="color:#4b5563;">${safeSummary}</p>` : '',
        `<p style="margin:24px 0;"><a href="${safeUrl}" style="background:#ea580c;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:700;">Read Full Post</a></p>`,
        `</div>`,
      ].join(''),
    });
  }
}
