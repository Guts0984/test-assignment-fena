import { createConfig } from '@fena/config/eslint';

export default createConfig({ dirname: import.meta.dirname, functional: false, nest: true });
