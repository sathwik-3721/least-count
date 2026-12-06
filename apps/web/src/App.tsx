import { lazy, Suspense, useState, useSyncExternalStore } from 'react';
import { MotionConfig } from 'motion/react';
import type { SoloSetup as Setup } from './game/solo';
import { loadPrefs, loadSetup, savePrefs, saveSetup, type Prefs } from './game/storage';
import { Home } from './screens/Home';
import { SoloSetup } from './screens/SoloSetup';
import { Table } from './screens/table/Table';

// Loaded on demand so the design-system page never weighs down the game bundle.
const Preview = lazy(() => import('./preview/Preview'));

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function useHash() {
  return useSyncExternalStore(subscribe, () => window.location.hash);
}

type Screen = { name: 'home' } | { name: 'setup' } | { name: 'play'; setup: Setup; key: number };

/**
 * Screens are plain state, not URLs, so the browser's Back button can't drop you out of a match
 * by accident. Only the design-system preview has a URL (#/preview).
 */
export function App() {
  const hash = useHash();
  const [screen, setScreen] = useState<Screen>({ name: 'home' });
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [lastSetup, setLastSetup] = useState<Setup>(loadSetup);

  const changePrefs = (next: Prefs) => {
    setPrefs(next);
    savePrefs(next);
  };

  let content;
  if (hash === '#/preview') {
    content = (
      <Suspense fallback={<p className="p-8 text-text-muted">Loading preview…</p>}>
        <Preview />
      </Suspense>
    );
  } else if (screen.name === 'setup') {
    content = (
      <SoloSetup
        initial={lastSetup}
        prefs={prefs}
        onPrefsChange={changePrefs}
        onBack={() => setScreen({ name: 'home' })}
        onStart={(setup) => {
          setLastSetup(setup);
          saveSetup(setup);
          setScreen({ name: 'play', setup, key: Date.now() });
        }}
      />
    );
  } else if (screen.name === 'play') {
    content = (
      <Table
        key={screen.key}
        setup={screen.setup}
        prefs={prefs}
        onLeave={() => setScreen({ name: 'home' })}
        onChangeSetup={() => setScreen({ name: 'setup' })}
      />
    );
  } else {
    content = <Home onPlaySolo={() => setScreen({ name: 'setup' })} />;
  }

  // reducedMotion="user": Framer Motion skips movement when the OS asks for reduced motion.
  return <MotionConfig reducedMotion="user">{content}</MotionConfig>;
}
