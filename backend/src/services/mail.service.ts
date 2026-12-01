import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

const DEFAULT_MAIL_TIMEOUT_MS = 10_000;
const RESEND_EMAILS_URL = 'https://api.resend.com/emails';

type MailProvider = 'smtp' | 'resend';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly provider = this.readProvider();
  private readonly mailFrom =
    process.env.MAIL_FROM?.trim() || process.env.SMTP_FROM?.trim();
  private readonly smtpHost = process.env.SMTP_HOST?.trim();
  private readonly smtpUser = process.env.SMTP_USER?.trim();
  // SMTP_PASSWORD is the documented deployment variable. SMTP_PASS remains as
  // a compatibility fallback for local installations created before it.
  private readonly smtpPassword =
    process.env.SMTP_PASSWORD?.trim() || process.env.SMTP_PASS?.trim();
  private readonly smtpPort = Number(process.env.SMTP_PORT || 587);
  private readonly smtpSecure =
    process.env.SMTP_SECURE?.trim().toLowerCase() === 'true' ||
    (!process.env.SMTP_SECURE && this.smtpPort === 465);
  private readonly resendApiKey = process.env.RESEND_API_KEY?.trim();
  private readonly timeout = this.readTimeout();
  private readonly transporter = this.createTransporter();

  private readProvider(): MailProvider | null {
    const provider = (process.env.MAIL_PROVIDER ?? 'smtp').trim().toLowerCase();
    return provider === 'smtp' || provider === 'resend' ? provider : null;
  }

  private readTimeout(): number {
    const configured = Number(process.env.MAIL_TIMEOUT_MS);
    return Number.isFinite(configured) && configured >= 1_000
      ? configured
      : DEFAULT_MAIL_TIMEOUT_MS;
  }

  private createTransporter() {
    if (
      this.provider !== 'smtp' ||
      !this.smtpHost ||
      !this.smtpUser ||
      !this.smtpPassword ||
      !this.mailFrom ||
      !Number.isInteger(this.smtpPort) ||
      this.smtpPort < 1 ||
      this.smtpPort > 65_535
    ) {
      return null;
    }

    return nodemailer.createTransport({
      host: this.smtpHost,
      port: this.smtpPort,
      secure: this.smtpSecure,
      auth: {
        user: this.smtpUser,
        pass: this.smtpPassword,
      },
      connectionTimeout: this.timeout,
      greetingTimeout: this.timeout,
      socketTimeout: this.timeout,
    });
  }

  private recoveryMessage(code: string) {
    return {
      subject: 'Sistema 007 - Recuperación de contraseña',
      text: [
        'Has solicitado recuperar tu contraseña de Sistema 007.',
        '',
        `Tu código de verificación es: ${code}`,
        '',
        'Este código vence en 10 minutos.',
        'Si no solicitaste este cambio, ignora este correo.',
      ].join('\n'),
    };
  }

  private unavailable(reason: string): never {
    this.logger.error(`MAIL_RECOVERY_${reason}`);
    throw new Error('Servicio de correo no disponible');
  }

  private async sendWithSmtp(destinationEmail: string, code: string) {
    if (!this.transporter || !this.mailFrom) {
      return this.unavailable('SMTP_CONFIGURATION_MISSING');
    }

    try {
      await this.transporter.sendMail({
        from: this.mailFrom,
        to: destinationEmail,
        ...this.recoveryMessage(code),
      });
    } catch (error: unknown) {
      const failureCode =
        typeof error === 'object' && error !== null && 'code' in error
          ? String(error.code)
          : 'UNKNOWN';
      return this.unavailable(`SMTP_DELIVERY_FAILED:${failureCode}`);
    }
  }

  private async sendWithResend(destinationEmail: string, code: string) {
    if (!this.resendApiKey || !this.mailFrom) {
      return this.unavailable('RESEND_CONFIGURATION_MISSING');
    }

    let response: Response;
    try {
      response = await fetch(RESEND_EMAILS_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.mailFrom,
          to: [destinationEmail],
          ...this.recoveryMessage(code),
        }),
        signal: AbortSignal.timeout(this.timeout),
      });
    } catch (error: unknown) {
      const failureCode =
        typeof error === 'object' && error !== null && 'name' in error
          ? String(error.name)
          : 'NETWORK_ERROR';
      return this.unavailable(`RESEND_DELIVERY_FAILED:${failureCode}`);
    }

    if (!response.ok) {
      return this.unavailable(`RESEND_HTTP_${response.status}`);
    }
  }

  async sendRecoveryCode(
    destinationEmail: string,
    code: string,
  ): Promise<void> {
    if (this.provider === 'smtp') {
      return this.sendWithSmtp(destinationEmail, code);
    }

    if (this.provider === 'resend') {
      return this.sendWithResend(destinationEmail, code);
    }

    return this.unavailable('PROVIDER_UNSUPPORTED');
  }
}
