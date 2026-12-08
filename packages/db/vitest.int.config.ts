import { integrationConfig } from '../../vitest.shared.js';

export default integrationConfig({ test: { globalSetup: ['./test/global-setup.ts'] } });
