import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { MailService } from './mail.service';

type SmtpMessage = {
  from: string;
  to: string;
  text: string;
};

const sendMail = jest.fn<Promise<unknown>, [SmtpMessage]>();

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(),
}));

describe('MailService', () => {
  const originalEnvironment = process.env;
  const originalFetch = global.fetch;
  const createTransport = jest.mocked(nodemailer.createTransport);

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...originalEnvironment,
      SMTP_HOST: 'smtp.example.test',
      SMTP_PORT: '587',
      SMTP_USER: 'sender@example.test',
      SMTP_PASSWORD: 'configured-password',
      MAIL_PROVIDER: 'smtp',
      MAIL_FROM: 'Sistema 007 <sender@example.test>',
      SMTP_SECURE: 'false',
      MAIL_TIMEOUT_MS: '12000',
    };
    createTransport.mockReturnValue({ sendMail } as never);
  });

  afterAll(() => {
    process.env = originalEnvironment;
    global.fetch = originalFetch;
  });

  it('uses the documented SMTP password variable and STARTTLS configuration', async () => {
    sendMail.mockResolvedValueOnce({});
    const service = new MailService();

    await service.sendRecoveryCode('patient@example.test', '123456');

    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.example.test',
        port: 587,
        secure: false,
        connectionTimeout: 12000,
        greetingTimeout: 12000,
        socketTimeout: 12000,
        auth: {
          user: 'sender@example.test',
          pass: 'configured-password',
        },
      }),
    );
    const message = sendMail.mock.calls[0]?.[0];
    expect(message).toEqual(
      expect.objectContaining({
        from: 'Sistema 007 <sender@example.test>',
        to: 'patient@example.test',
      }),
    );
    expect(message?.text).toContain('123456');
  });

  it('fails closed and logs only a safe error category when SMTP is incomplete', async () => {
    delete process.env.SMTP_PASSWORD;
    delete process.env.SMTP_PASS;
    const logger = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const service = new MailService();

    await expect(
      service.sendRecoveryCode('patient@example.test', '123456'),
    ).rejects.toThrow('Servicio de correo no disponible');

    expect(sendMail).not.toHaveBeenCalled();
    expect(logger).toHaveBeenCalledWith(
      expect.stringContaining('MAIL_RECOVERY_SMTP_CONFIGURATION_MISSING'),
    );
  });

  it('sends recovery mail through the Resend HTTPS API without creating SMTP transport', async () => {
    process.env.MAIL_PROVIDER = 'resend';
    process.env.RESEND_API_KEY = 'test-resend-key';
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    const service = new MailService();

    await service.sendRecoveryCode('patient@example.test', '123456');

    expect(createTransport).not.toHaveBeenCalled();
    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.resend.com/emails',
      expect.objectContaining({
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-resend-key',
          'Content-Type': 'application/json',
        },
      }),
    );

    const request = jest.mocked(global.fetch).mock.calls[0]?.[1];
    if (!request || typeof request.body !== 'string') {
      throw new Error('La solicitud HTTPS de Resend no contiene cuerpo JSON');
    }
    const requestBody: unknown = JSON.parse(request.body);
    expect(requestBody).toEqual(
      expect.objectContaining({
        from: 'Sistema 007 <sender@example.test>',
        to: ['patient@example.test'],
      }),
    );
  });

  it('fails closed and logs no recovery data when Resend rejects the request', async () => {
    process.env.MAIL_PROVIDER = 'resend';
    process.env.RESEND_API_KEY = 'test-resend-key';
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 });
    const logger = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const service = new MailService();

    await expect(
      service.sendRecoveryCode('patient@example.test', '123456'),
    ).rejects.toThrow('Servicio de correo no disponible');

    expect(logger).toHaveBeenCalledWith('MAIL_RECOVERY_RESEND_HTTP_503');
    expect(String(logger.mock.calls[0]?.[0])).not.toContain('123456');
    expect(String(logger.mock.calls[0]?.[0])).not.toContain('patient@example');
  });
});
