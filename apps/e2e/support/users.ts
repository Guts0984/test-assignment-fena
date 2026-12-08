/** Seeded customers (packages/db/src/seed/data.ts); every one uses the demo password. */
export const PASSWORD = 'Password123!';

export const USERS = {
  alice: 'alice@example.com', // GB · GBP · FURN20, WELCOME10, OLD15 (expired)
  liam: 'liam@example.ie', // IE · EUR · ELEC15, IRL5
  sophie: 'sophie@example.com', // GB · EUR · SAVE25
  ciara: 'ciara@example.ie', // IE · GBP
  james: 'james@example.com', // GB · GBP
  niamh: 'niamh@example.ie', // IE · EUR (brute-force target)
  oliver: 'oliver@example.com', // GB · GBP · VIP40
  emma: 'emma@example.ie', // IE · EUR
} as const;

export type User = keyof typeof USERS;

/** Users that get a saved session in global setup (niamh logs in inside her test). */
export const SIGNED_IN: readonly User[] = [
  'alice',
  'liam',
  'sophie',
  'ciara',
  'james',
  'oliver',
  'emma',
];

export const authFile = (user: User): string => `.auth/${user}.json`;
