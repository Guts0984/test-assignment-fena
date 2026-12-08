import { prepareTemplateDb } from '../src/testing/test-db.js';

export default async function setup(): Promise<void> {
  await prepareTemplateDb();
}
