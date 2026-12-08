// The wire schema lives in @fena/contracts (the browser parses it too); re-exported
// here for the API and worker, which publish it on `orders:<customerId>`.
export { type OrderUpdatedEvent, orderUpdatedEventSchema } from '@fena/contracts';
