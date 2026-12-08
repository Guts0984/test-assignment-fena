import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { Env } from '../config/env.schema.js';

export type OutgoingMail = {
  readonly messageId: string;
  readonly to: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
};

/** SMTP (Mailpit locally). Tests replace it with an in-memory fake. */
@Injectable()
export class MailTransportService implements OnApplicationShutdown {
  private readonly transporter: Transporter;
  private readonly from: string;
  /** EMAIL_FAILURE_RATE: share of sends that fail on purpose, to demo retries. */
  private readonly failureRate: number;

  constructor(config: ConfigService<Env, true>) {
    this.transporter = createTransport({
      host: config.get('SMTP_HOST', { infer: true }),
      port: config.get('SMTP_PORT', { infer: true }),
      secure: false,
      connectionTimeout: 5000,
      socketTimeout: 10_000,
    });
    this.from = config.get('EMAIL_FROM', { infer: true });
    this.failureRate = config.get('EMAIL_FAILURE_RATE', { infer: true });
  }

  async send(mail: OutgoingMail): Promise<void> {
    if (Math.random() < this.failureRate) throw new Error('Simulated transient SMTP failure');
    await this.transporter.sendMail({ from: this.from, ...mail });
  }

  onApplicationShutdown(): void {
    this.transporter.close();
  }
}
