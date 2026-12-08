import { createConfig } from './eslint/index.js';

export default createConfig({ dirname: import.meta.dirname, functional: false });
