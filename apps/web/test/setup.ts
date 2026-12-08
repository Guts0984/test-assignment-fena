import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, vi } from 'vitest';

// No vitest globals → Testing Library can't register its own auto-cleanup.
// Toasts are dismissed too, so sonner has no timers left that could fire after the
// jsdom environment is torn down ("window is not defined" after a green run).
afterEach(() => {
  toast.dismiss();
  cleanup();
});

// jsdom lacks these browser APIs (Radix ScrollArea, sonner swipe, media-query hooks).
if (typeof window !== 'undefined') {
  const noop = (): void => undefined;
  vi.stubGlobal(
    'ResizeObserver',
    // `function`, not an arrow: Radix calls it with `new`.
    vi.fn(function resizeObserver() {
      return { observe: noop, unobserve: noop, disconnect: noop };
    }),
  );
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addEventListener: noop,
      removeEventListener: noop,
      dispatchEvent: () => false,
    })),
  );
  Object.defineProperties(Element.prototype, {
    setPointerCapture: { value: noop, configurable: true },
    releasePointerCapture: { value: noop, configurable: true },
    hasPointerCapture: { value: () => false, configurable: true },
  });
}
