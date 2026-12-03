import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  lastResetToken: string | null = null;
  lastResetEmail: string | null = null;

  constructor(private readonly config: ConfigService) {}

  async sendPasswordReset(email: string, token: string): Promise<void> {
    this.lastResetToken = token;
    this.lastResetEmail = email;

    const frontendUrl = this.config.get<string>('paystack.frontendUrl', 'http://localhost:8080');
    const resetUrl = `${frontendUrl.replace(/\/$/, '')}/auth/reset-password?token=${encodeURIComponent(token)}`;

    if (!this.config.get<boolean>('smtp.enabled', false)) {
      this.logger.warn(`SMTP unset; password reset email for ${email} was not sent`);
      return;
    }

    const transporter = nodemailer.createTransport({
      host: this.config.get<string>('smtp.host'),
      port: this.config.get<number>('smtp.port', 587),
      secure: this.config.get<boolean>('smtp.secure', false),
      auth: this.config.get<string>('smtp.user')
        ? {
            user: this.config.get<string>('smtp.user'),
            pass: this.config.get<string>('smtp.pass'),
          }
        : undefined,
    });

    const info = await transporter.sendMail({
      from: this.config.get<string>('smtp.from'),
      to: email,
      subject: 'Reset your MK Store password',
      text: `Use this link to choose a new password. It expires in one hour.\n\n${resetUrl}\n`,
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      this.logger.log(`Password reset email preview: ${previewUrl}`);
    }
  }
}
