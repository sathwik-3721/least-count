import { lazy, Suspense, useState, useSyncExternalStore } from 'react';
import { MotionConfig } from 'motion/react';
import type { SoloSetup as Setup } from './game/solo';
import { loadPrefs, loadSetup, savePrefs, saveSetup, type Prefs } from './game/storage';
import { inviteCodeFromHash, savedRoomCode } from './net/session';
import { Home } from './screens/Home';
import { Online } from './screens/online/Online';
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

type Screen =
  | { name: 'home' }
  | { name: 'setup' }
  | { name: 'play'; setup: Setup; key: number }
  | { name: 'online'; inviteCode: string };

/** Start online if this is an invite link, or if this tab was seated in a room before a refresh. */
function initialScreen(): Screen {
  const inviteCode = inviteCodeFromHash(window.location.hash);
  if (inviteCode || savedRoomCode()) return { name: 'online', inviteCode: inviteCode ?? '' };
  return { name: 'home' };
}

/**
 * Screens are plain state, not URLs, so the browser's Back button can't drop you out of a match
 * by accident. Only the design-system preview has a URL (#/preview).
 */
export function App() {
  const hash = useHash();
  const [screen, setScreen] = useState<Screen>(initialScreen);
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
  } else if (screen.name === 'online') {
    content = (
      <Online
        prefs={prefs}
        onPrefsChange={changePrefs}
        inviteCode={screen.inviteCode}
        savedName={lastSetup.name}
        onNameUsed={(name) => {
          const next = { ...lastSetup, name };
          setLastSetup(next);
          saveSetup(next);
        }}
        onExit={() => {
          // Drop the invite link from the address bar so a refresh goes home.
          history.replaceState(null, '', window.location.pathname);
          setScreen({ name: 'home' });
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
    content = (
      <Home
        onPlaySolo={() => setScreen({ name: 'setup' })}
        onPlayOnline={() => setScreen({ name: 'online', inviteCode: '' })}
        lastSetup={lastSetup}
        onQuickDeal={() => setScreen({ name: 'play', setup: lastSetup, key: Date.now() })}
      />
    );
  }

  // reducedMotion="user": Framer Motion skips movement when the OS asks for reduced motion.
  return <MotionConfig reducedMotion="user">{content}</MotionConfig>;
}
