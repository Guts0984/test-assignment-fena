import { z } from 'zod';

const MAILPIT = process.env.MAILPIT_URL ?? 'http://mailpit:8025';

const searchSchema = z.object({ messages: z.array(z.object({ ID: z.string() })) });
const messageSchema = z.object({ Text: z.string() });

/** Messages to `to` whose subject contains `subject` (Mailpit search API). */
export const findEmails = async (
  to: string,
  subject: string,
): Promise<readonly { readonly ID: string }[]> => {
  const query = encodeURIComponent(`to:"${to}" subject:"${subject}"`);
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${query}`);
  return searchSchema.parse(await res.json()).messages;
};

export const emailText = async (id: string): Promise<string> => {
  const res = await fetch(`${MAILPIT}/api/v1/message/${id}`);
  return messageSchema.parse(await res.json()).Text;
};
