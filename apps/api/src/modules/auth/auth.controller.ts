import {
  type LoginRequest,
  loginRequestSchema,
  type MeResponse,
  type SessionResponse,
} from '@fena/api-schema';
import { Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { toCustomerView } from '../customers/customers.mapper.js';
import type { CustomerRow } from '../customers/customers.repository.js';
import { ClientIp, CurrentCustomer, CurrentSessionToken, Public } from './auth.decorators.js';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('sessions')
  @Public()
  @HttpCode(201)
  login(
    @Body({ schema: loginRequestSchema }) body: LoginRequest,
    @ClientIp() ip: string,
  ): Promise<SessionResponse> {
    return this.auth.login(body, ip);
  }

  @Delete('sessions/current')
  @HttpCode(204)
  async logout(@CurrentSessionToken() token: string): Promise<void> {
    await this.auth.logout(token);
  }

  @Get('me')
  me(@CurrentCustomer() customer: CustomerRow): MeResponse {
    return { customer: toCustomerView(customer) };
  }
}
