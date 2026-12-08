import { prepareTemplateDb } from '@fena/db/testing';

export default async function setup(): Promise<void> {
  await prepareTemplateDb();
}
