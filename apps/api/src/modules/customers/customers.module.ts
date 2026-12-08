import { Module } from '@nestjs/common';
import { CustomersRepository } from './customers.repository.js';

/** No controller: customer management is out of scope (brief §6). */
@Module({ providers: [CustomersRepository], exports: [CustomersRepository] })
export class CustomersModule {}
