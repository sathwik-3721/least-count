import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { MotionConfig } from 'motion/react';
import type { SoloGame, SoloSetup as Setup } from './game/solo';
import {
  clearSoloMatch,
  loadPrefs,
  loadSetup,
  loadSoloMatch,
  savePrefs,
  saveSetup,
  type Prefs,
} from './game/storage';
import { clearInviteFromUrl, inviteCodeFromLocation, savedRoomCode } from './net/session';
import { Home } from './screens/Home';
import { Online } from './screens/online/Online';
import { SoloSetup } from './screens/SoloSetup';
import { Table } from './screens/table/Table';
import { CardBackContext } from './ui';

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
  | { name: 'play'; setup: Setup; key: number; restored?: SoloGame | null }
  | { name: 'online'; inviteCode: string };

/**
 * Where a page load starts:
 * 1. an invite link (`?room=CODE`, or the older `#/join/CODE`) opens the Join form;
 * 2. a solo match this tab was playing before a refresh carries on;
 * 3. a room this tab was seated in before a refresh is resumed;
 * 4. otherwise, home.
 */
function initialScreen(): Screen {
  const inviteCode = inviteCodeFromLocation(window.location);
  if (inviteCode) return { name: 'online', inviteCode };
  const solo = loadSoloMatch();
  if (solo) return { name: 'play', setup: solo.setup, key: Date.now(), restored: solo };
  if (savedRoomCode()) return { name: 'online', inviteCode: '' };
  return { name: 'home' };
}

/** A new solo match from this setup (dropping any saved one). */
function newMatch(setup: Setup): Screen {
  clearSoloMatch();
  return { name: 'play', setup, key: Date.now() };
}

/**
 * Screens are plain state, not URLs, so the browser's Back button can't drop you out of a match
 * by accident. Only the design-system preview has a URL (#/preview).
 */
export function App() {
  const hash = useHash();
  const [screen, setScreen] = useState<Screen>(initialScreen);
  // Once read, the invite leaves the address bar, so a refresh after leaving the room goes home.
  // (An effect, not the state initializer, which StrictMode runs twice.)
  useEffect(clearInviteFromUrl, []);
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
          setScreen(newMatch(setup));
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
        onExit={() => setScreen({ name: 'home' })}
        onPlayBots={() => setScreen({ name: 'setup' })}
      />
    );
  } else if (screen.name === 'play') {
    content = (
      <Table
        key={screen.key}
        setup={screen.setup}
        restored={screen.restored ?? null}
        prefs={prefs}
        onPrefsChange={changePrefs}
        onLeave={() => {
          clearSoloMatch();
          setScreen({ name: 'home' });
        }}
        onChangeSetup={() => {
          clearSoloMatch();
          setScreen({ name: 'setup' });
        }}
      />
    );
  } else {
    content = (
      <Home
        onPlaySolo={() => setScreen({ name: 'setup' })}
        onPlayOnline={() => setScreen({ name: 'online', inviteCode: '' })}
        lastSetup={lastSetup}
        onQuickDeal={() => setScreen(newMatch(lastSetup))}
        sound={prefs.sound}
        onSoundChange={(sound) => changePrefs({ ...prefs, sound })}
      />
    );
  }

  // reducedMotion="user": Framer Motion skips movement when the OS asks for reduced motion.
  return (
    <MotionConfig reducedMotion="user">
      <CardBackContext value={prefs.cardBack}>{content}</CardBackContext>
    </MotionConfig>
  );
}
