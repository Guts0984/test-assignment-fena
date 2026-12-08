import {
  type CreateOrderRequest,
  createOrderRequestSchema,
  type ListOrdersQuery,
  listOrdersQuerySchema,
  type OrderDetail,
  type OrderListResponse,
  type Quote,
  type QuoteRequest,
  quoteRequestSchema,
} from '@fena/api-schema';
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { IdempotencyKey } from '../../infra/idempotency/idempotency-key.decorator.js';
import { CurrentCustomer } from '../auth/auth.decorators.js';
import type { CustomerRow } from '../customers/customers.repository.js';
import { toOrderDetail, toOrderSummary, toQuoteView } from './orders.mapper.js';
import { OrdersService } from './orders.service.js';

@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  @Post('quote')
  @HttpCode(200)
  async quote(
    @Body({ schema: quoteRequestSchema }) body: QuoteRequest,
    @CurrentCustomer() customer: CustomerRow,
  ): Promise<Quote> {
    const { quote, shortfalls } = await this.orders.quote(customer, body);
    return toQuoteView(quote, shortfalls);
  }

  @Post()
  @HttpCode(201)
  async create(
    @Body({ schema: createOrderRequestSchema }) body: CreateOrderRequest,
    @IdempotencyKey() key: string,
    @CurrentCustomer() customer: CustomerRow,
  ): Promise<OrderDetail> {
    const id = await this.orders.create(customer, body, key);
    return toOrderDetail(await this.orders.detail(customer, id), this.orders.now());
  }

  @Get()
  async list(
    @Query({ schema: listOrdersQuerySchema }) query: ListOrdersQuery,
    @CurrentCustomer() customer: CustomerRow,
  ): Promise<OrderListResponse> {
    const page = await this.orders.list(customer, query);
    return {
      items: page.items.map(toOrderSummary),
      nextCursor: page.nextCursor,
      serverTime: this.orders.now().toISOString(),
    };
  }

  @Get(':id')
  async detail(
    @Param('id') id: string,
    @CurrentCustomer() customer: CustomerRow,
  ): Promise<OrderDetail> {
    return toOrderDetail(await this.orders.detail(customer, id), this.orders.now());
  }
}
