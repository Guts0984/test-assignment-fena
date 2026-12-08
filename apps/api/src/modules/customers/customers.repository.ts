import { customers, type Executor } from '@fena/db';
import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../../infra/database/database.service.js';

export type CustomerRow = typeof customers.$inferSelect;

@Injectable()
export class CustomersRepository {
  constructor(private readonly database: DatabaseService) {}

  /** Case-insensitive via citext. */
  async findByEmail(email: string, tx: Executor = this.database.db): Promise<CustomerRow | null> {
    const [row] = await tx
      .select()
      .from(customers)
      .where(eq(customers.email, email.trim()))
      .limit(1);
    return row ?? null;
  }

  async findById(id: string, tx: Executor = this.database.db): Promise<CustomerRow | null> {
    const [row] = await tx.select().from(customers).where(eq(customers.id, id)).limit(1);
    return row ?? null;
  }
}
