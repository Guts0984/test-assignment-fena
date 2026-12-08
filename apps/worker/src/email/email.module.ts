import { Module } from '@nestjs/common';
import { OrdersRepository } from '../shared/orders.repository.js';
import { EmailNotificationsRepository } from './email-notifications.repository.js';
import { EmailProcessor } from './email.processor.js';
import { EmailService } from './email.service.js';
import { FailureSimulator } from './failure-simulator.service.js';
import { MailTransportService } from './mail-transport.service.js';

@Module({
  providers: [
    EmailService,
    EmailProcessor,
    EmailNotificationsRepository,
    MailTransportService,
    FailureSimulator,
    OrdersRepository,
  ],
  exports: [EmailService, EmailNotificationsRepository],
})
export class EmailModule {}
