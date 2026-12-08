import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { LockoutService } from './lockout.service.js';
import { PasswordService } from './password.service.js';
import { SessionGuard } from './session.guard.js';
import { SessionService } from './session.service.js';

@Module({
  imports: [CustomersModule],
  controllers: [AuthController],
  providers: [AuthService, PasswordService, LockoutService, SessionService, SessionGuard],
  exports: [SessionService, SessionGuard, PasswordService],
})
export class AuthModule {}
