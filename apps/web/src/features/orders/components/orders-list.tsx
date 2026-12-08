'use client';

import type { OrderListFilter, OrderListResponse, OrderSummary } from '@fena/contracts';
import { formatMoney } from '@fena/domain';
import { ChevronRight, PackageOpen } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryStates } from 'nuqs';
import { Button } from '@/shared/ui/button';
import { Skeleton } from '@/shared/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { useOrders } from '../api/orders';
import { localDeadline } from '../model/expiry';
import { orderFilterParsers } from '../model/filters';
import { EMPTY_TAB_COPY, isUnpaid, ORDER_TABS } from '../model/status-meta';
import { ExpiryCountdown } from './expiry-countdown';
import { StatusBadges } from './status-badges';

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' });

type Row = { readonly order: OrderSummary; readonly deadline: number };

const ExpiresIn = ({ row }: { readonly row: Row }) =>
  isUnpaid(row.order.paymentStatus) ? (
    <ExpiryCountdown deadline={row.deadline} />
  ) : (
    <span className="text-muted-foreground">—</span>
  );

const href = (o: OrderSummary) => `/orders/${o.id}` as const;

export const OrdersList = ({
  initial,
}: {
  readonly initial: { readonly status: OrderListFilter | null; readonly page: OrderListResponse };
}) => {
  const router = useRouter();
  const [{ status }, setFilters] = useQueryStates(orderFilterParsers, { history: 'replace' });
  const query = useOrders(status, initial);
  const rows: readonly Row[] =
    query.data?.pages.flatMap((p) =>
      p.data.items.map((order) => ({
        order,
        deadline: localDeadline(order.expiresAt, p.data.serverTime, p.receivedAt),
      })),
    ) ?? [];

  return (
    <Tabs
      value={status ?? 'all'}
      onValueChange={(v) => {
        const tab = ORDER_TABS.find((t) => t.value === v);
        void setFilters({ status: tab === undefined || tab.value === 'all' ? null : tab.value });
      }}
      className="grid gap-4"
    >
      {/* Phones: the tabs scroll sideways without a visible scrollbar; md+: no scrolling. */}
      <div className="-mx-4 overflow-x-auto overflow-y-hidden px-4 py-0.5 [scrollbar-width:none] md:mx-0 md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden">
        <TabsList>
          {ORDER_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value={status ?? 'all'} className="grid gap-4">
        {query.isPending ? (
          <div className="grid gap-3" aria-busy="true">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-16 w-full rounded-xl" />
            ))}
          </div>
        ) : query.isError ? (
          <div role="alert" className="bg-card rounded-2xl border p-8 text-center">
            <p className="font-medium">We couldn’t load your orders.</p>
            <Button variant="outline" className="mt-4" onClick={() => void query.refetch()}>
              Try again
            </Button>
          </div>
        ) : rows.length === 0 ? (
          <div className="bg-card flex flex-col items-center gap-3 rounded-2xl border px-6 py-16 text-center">
            <div className="bg-muted grid size-14 place-items-center rounded-full">
              <PackageOpen className="text-muted-foreground size-6" aria-hidden />
            </div>
            <p className="font-medium">{EMPTY_TAB_COPY[status ?? 'all']}</p>
            <Button asChild variant="outline">
              <Link href="/">Browse products</Link>
            </Button>
          </div>
        ) : (
          <>
            {/* Desktop: table */}
            <div className="bg-card hidden overflow-hidden rounded-2xl border md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Order</TableHead>
                    <TableHead>Items</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Expires in</TableHead>
                    <TableHead className="w-10">
                      <span className="sr-only">Open</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((row) => (
                    <TableRow
                      key={row.order.id}
                      className="cursor-pointer"
                      onClick={() => {
                        router.push(href(row.order));
                      }}
                    >
                      <TableCell className="pl-4">
                        <Link
                          href={href(row.order)}
                          className="font-mono font-medium hover:underline"
                          onClick={(e) => {
                            e.stopPropagation();
                          }}
                        >
                          {row.order.number}
                        </Link>
                        <p className="text-muted-foreground text-xs">
                          {dateFormat.format(new Date(row.order.createdAt))}
                        </p>
                      </TableCell>
                      <TableCell className="tabular-nums">{row.order.itemCount}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {formatMoney(row.order.totalMinor, row.order.currency)}
                      </TableCell>
                      <TableCell>
                        <StatusBadges
                          orderStatus={row.order.orderStatus}
                          paymentStatus={row.order.paymentStatus}
                        />
                      </TableCell>
                      <TableCell>
                        <ExpiresIn row={row} />
                      </TableCell>
                      <TableCell>
                        <ChevronRight className="text-muted-foreground size-4" aria-hidden />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            {/* Mobile: cards */}
            <ul className="grid gap-3 md:hidden">
              {rows.map((row) => (
                <li key={row.order.id}>
                  <Link
                    href={href(row.order)}
                    className="bg-card focus-visible:ring-primary/50 grid gap-3 rounded-2xl border p-4 outline-none focus-visible:ring-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono font-medium">{row.order.number}</p>
                        <p className="text-muted-foreground text-xs">
                          {dateFormat.format(new Date(row.order.createdAt))} · {row.order.itemCount}{' '}
                          {row.order.itemCount === 1 ? 'item' : 'items'}
                        </p>
                      </div>
                      <p className="font-mono font-semibold tabular-nums">
                        {formatMoney(row.order.totalMinor, row.order.currency)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <StatusBadges
                        orderStatus={row.order.orderStatus}
                        paymentStatus={row.order.paymentStatus}
                      />
                      {isUnpaid(row.order.paymentStatus) && (
                        <span className="text-xs">
                          Expires in <ExpiresIn row={row} />
                        </span>
                      )}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>

            {query.hasNextPage && (
              <div className="flex justify-center">
                <Button
                  variant="outline"
                  disabled={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                >
                  {query.isFetchingNextPage ? 'Loading…' : 'Load more'}
                </Button>
              </div>
            )}
          </>
        )}
      </TabsContent>
    </Tabs>
  );
};
