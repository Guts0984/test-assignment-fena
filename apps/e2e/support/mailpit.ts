const MAILPIT = process.env.MAILPIT_URL ?? 'http://mailpit:8025';

type Message = {
  readonly ID: string;
  readonly Subject: string;
  readonly To: { Address: string }[];
};

/** Messages to `to` whose subject contains `subject` (Mailpit search API). */
export const findEmails = async (to: string, subject: string): Promise<readonly Message[]> => {
  const query = encodeURIComponent(`to:"${to}" subject:"${subject}"`);
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${query}`);
  const body = (await res.json()) as { messages: Message[] };
  return body.messages;
};

export const emailText = async (id: string): Promise<string> => {
  const res = await fetch(`${MAILPIT}/api/v1/message/${id}`);
  return ((await res.json()) as { Text: string }).Text;
};
