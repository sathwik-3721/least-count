import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BOT_LEVELS, MAX_PLAYERS, type BotLevel, type RuleConfig } from '@least-count/engine';
import { BOT_NAMES } from '@least-count/protocol';
import type { SoloSetup as Setup } from '../game/solo';
import { RULE_FIELDS } from '../game/rules';
import type { Prefs } from '../game/storage';
import { BotIcon, Button, CloseIcon, Panel, Segmented } from '../ui';

const LEVEL_LABELS: Record<BotLevel, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const LEVEL_OPTIONS = BOT_LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] }));
const MAX_BOTS = MAX_PLAYERS - 1;

export interface SoloSetupProps {
  initial: Setup;
  prefs: Prefs;
  onPrefsChange: (prefs: Prefs) => void;
  onStart: (setup: Setup) => void;
  onBack: () => void;
}

export function SoloSetup({ initial, prefs, onPrefsChange, onStart, onBack }: SoloSetupProps) {
  const [name, setName] = useState(initial.name);
  const [bots, setBots] = useState<BotLevel[]>([...initial.bots]);
  const [config, setConfig] = useState<RuleConfig>(initial.config);

  const setRule = <K extends keyof RuleConfig>(key: K, value: RuleConfig[K]) =>
    setConfig((c) => ({ ...c, [key]: value }));

  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col gap-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] sm:pt-10">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-3xl sm:text-4xl">Play vs bots</h1>
        <Button variant="ghost" onClick={onBack}>
          Back
        </Button>
      </header>

      <form
        className="flex flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          onStart({ name: name.trim(), bots, config });
        }}
      >
        <Panel className="flex flex-col gap-2">
          <label htmlFor="player-name" className="text-sm text-text-muted">
            Your name
          </label>
          <input
            id="player-name"
            value={name}
            maxLength={20}
            autoComplete="nickname"
            placeholder="You"
            onChange={(e) => setName(e.target.value)}
            className="min-h-12 rounded-xl border border-panel-border bg-bg px-4 text-text transition-colors duration-150 placeholder:text-text-muted hover:border-text-muted focus-visible:border-valid"
          />
        </Panel>

        <Panel className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl">Opponents</h2>
            <span className="numeric text-sm text-text-muted">{bots.length + 1} players</span>
          </div>
          <ul className="flex flex-col">
            <AnimatePresence initial={false}>
              {bots.map((level, i) => (
                <motion.li
                  key={i}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                  className="overflow-hidden"
                >
                  <div className="flex items-center gap-3 py-1">
                    <span className="flex w-24 shrink-0 items-center gap-2 font-semibold">
                      <BotIcon className="text-text-muted" />
                      {BOT_NAMES[i]}
                    </span>
                    <Segmented
                      label={`${BOT_NAMES[i]}'s level`}
                      hideLabel
                      className="flex-1"
                      value={level}
                      options={LEVEL_OPTIONS}
                      onChange={(v) => setBots((b) => b.map((x, j) => (j === i ? v : x)))}
                    />
                    <button
                      type="button"
                      aria-label={`Remove ${BOT_NAMES[i]}`}
                      disabled={bots.length <= 1}
                      onClick={() => setBots((b) => b.filter((_, j) => j !== i))}
                      className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-text-muted transition-[transform,background-color,color] duration-150 ease-out enabled:hover:bg-panel-raised enabled:hover:text-text enabled:active:scale-[0.97] disabled:cursor-not-allowed disabled:text-panel-border"
                    >
                      <CloseIcon />
                    </button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <Button
            disabled={bots.length >= MAX_BOTS}
            onClick={() => setBots((b) => [...b, b.at(-1) ?? 'medium'])}
          >
            Add a bot
          </Button>
        </Panel>

        <Panel className="flex flex-col gap-4">
          <h2 className="text-xl">House rules</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {RULE_FIELDS.map((field) => (
              <div key={field.key} className="flex flex-col gap-1">
                <Segmented
                  label={field.label}
                  value={config[field.key]}
                  options={field.options}
                  onChange={(v) => setRule(field.key, v)}
                />
                {field.hint && <p className="text-xs text-text-muted">{field.hint}</p>}
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="flex flex-col gap-2">
          <h2 className="text-xl">Your display</h2>
          <Segmented
            label="Four-color deck (green clubs, blue diamonds)"
            value={prefs.fourColor}
            options={[
              { value: false, label: 'Off' },
              { value: true, label: 'On' },
            ]}
            onChange={(fourColor) => onPrefsChange({ ...prefs, fourColor })}
          />
        </Panel>

        {/* A solid bar, so the form scrolls under it instead of showing through. */}
        <div className="sticky bottom-0 z-10 -mx-4 mt-auto bg-linear-to-t from-bg from-60% to-transparent px-4 pt-6 pb-safe">
          <Button type="submit" variant="primary" size="lg" className="w-full shadow-2xl">
            Deal
          </Button>
        </div>
      </form>
    </main>
  );
}
