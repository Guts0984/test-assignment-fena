/** Seeded customers (packages/db/src/seed/data.ts); every one uses the demo password. */
export const PASSWORD = 'Password123!';

/** Customers that get a saved session in the auth setup project. */
export const SIGNED_IN_USERS = {
  alice: 'alice@example.com', // GB · GBP · FURN20, WELCOME10, OLD15 (expired)
  liam: 'liam@example.ie', // IE · EUR · ELEC15, IRL5
  sophie: 'sophie@example.com', // GB · EUR · SAVE25
  ciara: 'ciara@example.ie', // IE · GBP
  james: 'james@example.com', // GB · GBP
  oliver: 'oliver@example.com', // GB · GBP · VIP40
  emma: 'emma@example.ie', // IE · EUR
} as const;

export const USERS = {
  ...SIGNED_IN_USERS,
  niamh: 'niamh@example.ie', // IE · EUR · brute-force target, signs in inside her test
} as const;

export type User = keyof typeof SIGNED_IN_USERS;

export const authFile = (user: string): string => `.auth/${user}.json`;
