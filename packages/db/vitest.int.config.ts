import { integrationPreset } from '@fena/config/vitest';

export default integrationPreset({ test: { globalSetup: ['./test/global-setup.ts'] } });
