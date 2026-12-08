export { proxy } from '@/_app/proxy';

// Next reads the matcher statically from this file. Everything except Next's own assets.
export const config = { matcher: ['/((?!_next/).*)'] };
