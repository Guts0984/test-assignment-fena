import {
  type Currency,
  type DeliveryCountry,
  formatMoney,
  formatOrderNumber,
  formatVatRate,
} from '@fena/domain';

/** Order data an email needs — a snapshot, so later changes don't alter what was sent. */
export type EmailOrder = {
  readonly number: number;
  readonly currency: Currency;
  readonly deliveryCountry: DeliveryCountry;
  readonly vatRateBp: number;
  readonly couponCode: string | null;
  readonly subtotalMinor: number;
  readonly discountMinor: number;
  readonly vatMinor: number;
  readonly totalMinor: number;
  readonly lines: readonly {
    readonly name: string;
    readonly quantity: number;
    readonly unitPriceMinor: number;
    readonly totalMinor: number;
  }[];
  readonly orderUrl: string;
};

export type RenderedEmail = {
  readonly subject: string;
  readonly text: string;
  readonly html: string;
};

const COUNTRY = { GB: 'United Kingdom', IE: 'Ireland' } as const;

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const totalsRows = (o: EmailOrder): readonly (readonly [string, string])[] => {
  const money = (m: number) => formatMoney(m, o.currency);
  return [
    ['Subtotal (ex. VAT)', money(o.subtotalMinor)],
    ...(o.discountMinor > 0
      ? [
          [
            `Discount${o.couponCode === null ? '' : ` (${o.couponCode})`}`,
            `−${money(o.discountMinor)}`,
          ] as const,
        ]
      : []),
    [`VAT (${formatVatRate(o.vatRateBp)})`, money(o.vatMinor)],
    ['Total', money(o.totalMinor)],
  ];
};

const render = (o: EmailOrder, heading: string, intro: string): RenderedEmail => {
  const number = formatOrderNumber(o.number);
  const money = (m: number) => formatMoney(m, o.currency);
  const totals = totalsRows(o);
  const text = [
    heading,
    '',
    intro,
    '',
    ...o.lines.map(
      (l) =>
        `${l.name} × ${String(l.quantity)} @ ${money(l.unitPriceMinor)} = ${money(l.totalMinor)}`,
    ),
    '',
    ...totals.map(([label, value]) => `${label}: ${value}`),
    `Delivery country: ${COUNTRY[o.deliveryCountry]}`,
    '',
    `View your order: ${o.orderUrl}`,
  ].join('\n');

  const row = (cells: readonly string[], bold = false) =>
    `<tr>${cells.map((c, i) => `<td style="padding:6px 8px;${i > 0 ? 'text-align:right;' : ''}${bold ? 'font-weight:600;' : ''}">${c}</td>`).join('')}</tr>`;
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#0f172a;max-width:560px;margin:auto">
<h1 style="font-size:20px">${escapeHtml(heading)}</h1>
<p>${escapeHtml(intro)}</p>
<table style="width:100%;border-collapse:collapse">
${row(['Item', 'Qty', 'Unit (ex. VAT)', 'Line total'], true)}
${o.lines.map((l) => row([escapeHtml(l.name), String(l.quantity), money(l.unitPriceMinor), money(l.totalMinor)])).join('\n')}
</table>
<table style="width:100%;border-collapse:collapse;margin-top:12px">
${totals.map(([label, value], i) => row([escapeHtml(label), value], i === totals.length - 1)).join('\n')}
</table>
<p>Delivery country: ${COUNTRY[o.deliveryCountry]}</p>
<p><a href="${escapeHtml(o.orderUrl)}">View order ${number}</a></p>
</body></html>`;
  return { subject: '', text, html };
};

/** "Order confirmed" [R-MAIL-1]. */
export const renderOrderConfirmed = (o: EmailOrder): RenderedEmail => {
  const number = formatOrderNumber(o.number);
  return {
    ...render(o, `Order ${number} confirmed`, 'Thanks — your payment was received.'),
    subject: `Order ${number} confirmed`,
  };
};

/** "Refund processed" [R-MAIL-5]. */
export const renderRefundCompleted = (o: EmailOrder): RenderedEmail => {
  const number = formatOrderNumber(o.number);
  return {
    ...render(
      o,
      `Refund for order ${number} processed`,
      `We have refunded ${formatMoney(o.totalMinor, o.currency)}.`,
    ),
    subject: `Refund for order ${number} processed`,
  };
};
