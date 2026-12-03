import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';

export type OrderReceiptLine = {
  name: string;
  detail: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type OrderReceiptPayload = {
  orderId: string;
  customerName: string;
  currency: string;
  subtotal: number;
  deliveryFee: number;
  taxAmount: number;
  vatAmount: number;
  discountAmount: number;
  totalAmount: number;
  items: OrderReceiptLine[];
  paidAt: Date;
  orderUrl: string;
};

@Injectable()
export class MailerService {
  private readonly logger = new Logger(MailerService.name);
  lastResetToken: string | null = null;
  lastResetEmail: string | null = null;
  lastReceiptEmail: string | null = null;
  lastReceiptOrderId: string | null = null;

  constructor(private readonly config: ConfigService) {}

  async sendPasswordReset(email: string, token: string): Promise<void> {
    this.lastResetToken = token;
    this.lastResetEmail = email;

    const frontendUrl = this.config.get<string>('paystack.frontendUrl', 'http://localhost:8080');
    const resetUrl = `${frontendUrl.replace(/\/$/, '')}/auth/reset-password?token=${encodeURIComponent(token)}`;

    await this.dispatch({
      to: email,
      subject: 'Reset your MK Store password',
      text: `Use this link to choose a new password. It expires in one hour.\n\n${resetUrl}\n`,
      skippedLog: `SMTP unset; password reset email for ${email} was not sent`,
    });
  }

  async sendOrderReceipt(email: string, receipt: OrderReceiptPayload): Promise<void> {
    this.lastReceiptEmail = email;
    this.lastReceiptOrderId = receipt.orderId;

    const money = (amount: number): string => `${receipt.currency} ${amount.toFixed(2)}`;

    const itemLines = receipt.items
      .map(
        (item) =>
          `${item.quantity} × ${item.name}${item.detail ? ` (${item.detail})` : ''} — ${money(item.lineTotal)}`,
      )
      .join('\n');

    const text = [
      'Thanks for your purchase at MK Store.',
      '',
      `Order: ${receipt.orderId}`,
      `Customer: ${receipt.customerName}`,
      `Paid: ${receipt.paidAt.toISOString()}`,
      '',
      'Items',
      itemLines,
      '',
      `Subtotal: ${money(receipt.subtotal)}`,
      receipt.discountAmount > 0 ? `Discount: -${money(receipt.discountAmount)}` : null,
      receipt.deliveryFee > 0 ? `Delivery: ${money(receipt.deliveryFee)}` : null,
      receipt.taxAmount > 0 ? `Tax: ${money(receipt.taxAmount)}` : null,
      receipt.vatAmount > 0 ? `VAT: ${money(receipt.vatAmount)}` : null,
      `Total paid: ${money(receipt.totalAmount)}`,
      '',
      `View your order: ${receipt.orderUrl}`,
    ]
      .filter((line): line is string => line != null)
      .join('\n');

    const rows = receipt.items
      .map(
        (item) => `
        <tr>
          <td style="padding:8px 0;border-bottom:1px solid #eee">
            <div style="font-weight:600">${escapeHtml(item.name)}</div>
            <div style="color:#6e6e73;font-size:12px">
              ${escapeHtml(item.detail || '—')} · qty ${item.quantity}
            </div>
          </td>
          <td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;white-space:nowrap">
            ${escapeHtml(money(item.lineTotal))}
          </td>
        </tr>`,
      )
      .join('');

    const summary = (label: string, amount: number, opts?: { negative?: boolean }): string => {
      if (amount <= 0 && label !== 'Total paid') return '';
      const value = opts?.negative ? -amount : amount;
      return `<div style="display:flex;justify-content:space-between;gap:12px;margin:6px 0;font-size:13px">
        <span>${escapeHtml(label)}</span>
        <span>${escapeHtml(money(value))}</span>
      </div>`;
    };

    const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1d1d1f">
    <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;padding:28px 24px">
      <h1 style="margin:0 0 4px;font-size:22px;letter-spacing:-0.03em">MK Store</h1>
      <p style="margin:0;color:#6e6e73;font-size:13px">Payment receipt</p>
      <p style="margin:16px 0 0;font-size:14px">Hi ${escapeHtml(receipt.customerName)}, thanks for your order.</p>
      <p style="margin:8px 0 0;color:#6e6e73;font-size:12px">Order ${escapeHtml(receipt.orderId)}</p>
      <table style="width:100%;border-collapse:collapse;margin-top:20px">${rows}</table>
      <div style="border-top:1px solid #d2d2d7;margin:16px 0"></div>
      ${summary('Subtotal', receipt.subtotal)}
      ${summary('Discount', receipt.discountAmount, { negative: true })}
      ${summary('Delivery', receipt.deliveryFee)}
      ${summary('Tax', receipt.taxAmount)}
      ${summary('VAT', receipt.vatAmount)}
      <div style="display:flex;justify-content:space-between;gap:12px;margin-top:10px;font-size:16px;font-weight:700">
        <span>Total paid</span>
        <span>${escapeHtml(money(receipt.totalAmount))}</span>
      </div>
      <p style="margin:24px 0 0">
        <a href="${escapeHtml(receipt.orderUrl)}" style="color:#0071e3;text-decoration:none;font-size:14px">
          View order history ›
        </a>
      </p>
    </div>
  </body>
</html>`;

    await this.dispatch({
      to: email,
      subject: `Your MK Store receipt · ${receipt.orderId.slice(0, 10)}`,
      text,
      html,
      skippedLog: `SMTP unset; receipt email for order ${receipt.orderId} was not sent`,
    });
  }

  private async dispatch(input: {
    to: string;
    subject: string;
    text: string;
    html?: string;
    skippedLog: string;
  }): Promise<void> {
    if (!this.config.get<boolean>('smtp.enabled', false)) {
      this.logger.warn(input.skippedLog);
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

    const info: SMTPTransport.SentMessageInfo = await transporter.sendMail({
      from: this.config.get<string>('smtp.from'),
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      this.logger.log(`Email preview: ${previewUrl}`);
    }
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
