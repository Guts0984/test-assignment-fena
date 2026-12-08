import { SetMetadata } from '@nestjs/common';

export const SKIP_INTERNAL_TOKEN = 'skipInternalToken';

/** Only for container healthchecks: the route needs no X-Internal-Token. */
export const SkipInternalToken = (): MethodDecorator & ClassDecorator =>
  SetMetadata(SKIP_INTERNAL_TOKEN, true);
