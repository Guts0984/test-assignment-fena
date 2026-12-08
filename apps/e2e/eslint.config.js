import { createConfig } from '@fena/config/eslint';

// Test runner code: imperative Playwright style, functional rules off (like the Nest apps).
export default createConfig({ dirname: import.meta.dirname, functional: false });
