import { lazy, Suspense, useSyncExternalStore } from 'react';
import { ENGINE_VERSION } from '@least-count/engine';
import { Button } from './ui';

// Loaded on demand so the design-system page never weighs down the game bundle.
const Preview = lazy(() => import('./preview/Preview'));

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function useHash() {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}

// Placeholder home screen. Phase 4 adds the real screens and routing.
export function App() {
  const hash = useHash();

  if (hash === '#/preview') {
    return (
      <Suspense fallback={<p className="p-8 text-text-muted">Loading preview…</p>}>
        <Preview />
      </Suspense>
    );
  }

  return (
    <main className="felt flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-5xl">Least Count</h1>
      <p className="numeric text-sm text-text-muted">engine v{ENGINE_VERSION}</p>
      <Button variant="secondary" onClick={() => (window.location.hash = '#/preview')}>
        Design system preview
      </Button>
    </main>
  );
}
