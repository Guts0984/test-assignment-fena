import { Module } from '@nestjs/common';
import { EmailNotificationsRepository } from '../shared/email-notifications.repository.js';
import { OrdersRepository } from '../shared/orders.repository.js';
import { EmailProcessor } from './email.processor.js';
import { EmailService } from './email.service.js';
import { MailTransportService } from './mail-transport.service.js';

@Module({
  providers: [
    EmailService,
    EmailProcessor,
    EmailNotificationsRepository,
    MailTransportService,
    OrdersRepository,
  ],
})
export class EmailModule {}
