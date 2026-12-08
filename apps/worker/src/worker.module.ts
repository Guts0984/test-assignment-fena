import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { type Env, validateEnv } from './config/env.schema.js';
import { EmailModule } from './email/email.module.js';
import { ExpiryModule } from './expiry/expiry.module.js';
import { HeartbeatService } from './health/heartbeat.service.js';
import { InfraModule } from './infra/infra.module.js';
import { MaintenanceModule } from './maintenance/maintenance.module.js';
import { OutboxModule } from './outbox/outbox.module.js';
import { RefundsModule } from './refunds/refunds.module.js';
import { SchedulersService } from './schedulers.service.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      cache: true,
      validate: validateEnv,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL', { infer: true }),
          customProps: () => ({ service: 'orders-worker' }),
        },
      }),
    }),
    InfraModule,
    OutboxModule,
    ExpiryModule,
    EmailModule,
    RefundsModule,
    MaintenanceModule,
  ],
  providers: [HeartbeatService, SchedulersService],
})
export class WorkerModule {}
