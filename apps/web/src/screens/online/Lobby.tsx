import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  BOT_LEVELS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  type BotLevel,
  type RuleConfig,
} from '@least-count/engine';
import type { Ack, RoomView, SeatView } from '@least-count/protocol';
import { RULE_FIELDS } from '../../game/rules';
import type { Prefs } from '../../game/storage';
import { inviteLink } from '../../net/session';
import { DisplayPrefs } from '../DisplayPrefs';
import { RulesModal } from '../RulesModal';
import type { Online } from '../../net/useOnline';
import {
  AlertIcon,
  Avatar,
  Button,
  CheckIcon,
  CloseIcon,
  CrownIcon,
  Panel,
  Pill,
  Segmented,
  StatusDot,
} from '../../ui';

const LEVEL_LABELS: Record<BotLevel, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
const LEVEL_OPTIONS = BOT_LEVELS.map((value) => ({ value, label: LEVEL_LABELS[value] }));

export interface LobbyProps {
  room: RoomView;
  online: Online;
  prefs: Prefs;
  onPrefsChange: (prefs: Prefs) => void;
}

/** The room before a game: who's here, the host's settings, and Start. */
export function Lobby({ room, online, prefs, onPrefsChange }: LobbyProps) {
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [botLevel, setBotLevel] = useState<BotLevel>('medium');
  const isHost = room.you === room.hostId;
  const host = room.seats.find((s) => s.id === room.hostId);
  const full = room.seats.length >= MAX_PLAYERS;

  /** Runs a request and shows its error, if any. */
  const run = async (request: Promise<Ack>) => {
    const result = await request;
    setError(result.ok ? null : result.error);
  };

  /** One click: the `?room=CODE` link goes on the clipboard, ready to paste anywhere. */
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(inviteLink(room.code));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The clipboard is blocked (an old browser, plain http): the code is on screen.
    }
  }

  /** Phones: the system share sheet (WhatsApp and friends), as well as the copy button. */
  async function share() {
    try {
      await navigator.share({
        title: 'Least Count',
        text: `Join my Least Count table: ${room.code}`,
        url: inviteLink(room.code),
      });
    } catch {
      // The user closed the share sheet.
    }
  }
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const setRule = <K extends keyof RuleConfig>(key: K, value: RuleConfig[K]) =>
    void run(online.update({ config: { [key]: value } }));

  const tooFew = room.seats.length < MIN_PLAYERS;

  return (
    <main className="lounge mx-auto flex min-h-dvh max-w-3xl flex-col gap-6 px-4 pt-[max(1.5rem,env(safe-area-inset-top))] sm:pt-10">
      <h1 className="sr-only">Lobby</h1>
      <header className="flex flex-wrap items-center justify-between gap-4">
        {/* A ticket: dashed gold edge, so the code reads as the thing to share. */}
        <div className="rounded-2xl border border-dashed border-gold/60 bg-glass/60 px-5 py-3">
          <p className="font-mono text-xs tracking-widest text-gold uppercase">Room code</p>
          <p
            className="numeric font-display text-4xl font-extrabold tracking-[0.3em] max-[379px]:text-3xl sm:text-5xl"
            aria-label={`Room code ${room.code.split('').join(' ')}`}
          >
            {room.code}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => void copyLink()}
            className={copied ? 'border-valid text-valid' : ''}
          >
            {/* The label morphs (with a little blur) instead of blinking between states. */}
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={copied ? 'copied' : 'invite'}
                initial={{ opacity: 0, filter: 'blur(2px)', scale: 0.96 }}
                animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }}
                exit={{ opacity: 0, filter: 'blur(2px)', scale: 0.96 }}
                transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                className="flex items-center gap-2"
              >
                {copied && <CheckIcon />}
                {copied ? 'Link copied' : 'Copy invite link'}
              </motion.span>
            </AnimatePresence>
          </Button>
          {canShare && <Button onClick={() => void share()}>Share</Button>}
          <Button variant="ghost" onClick={() => void online.leave()}>
            Leave
          </Button>
        </div>
      </header>

      {online.connection !== 'online' && (
        <Pill tone="danger" icon={<AlertIcon />} className="self-start">
          Reconnecting…
        </Pill>
      )}

      <Panel glass className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl">Players</h2>
          <span className="numeric font-mono text-sm text-text-muted">
            {room.seats.length} / {MAX_PLAYERS}
          </span>
        </div>
        <ul className="flex flex-col gap-2">
          <AnimatePresence initial={false}>
            {room.seats.map((seat) => (
              <SeatRow
                key={seat.id}
                seat={seat}
                room={room}
                isHost={isHost}
                onLevel={(level) => void run(online.setBotLevel(seat.id, level))}
                onKick={() => void run(online.kick(seat.id))}
                onMakeHost={() => void run(online.transferHost(seat.id))}
              />
            ))}
          </AnimatePresence>
        </ul>
        {isHost && (
          <div className="flex flex-wrap items-end gap-2">
            <Segmented
              label="New bot's level"
              className="min-w-56 flex-1"
              value={botLevel}
              options={LEVEL_OPTIONS}
              onChange={setBotLevel}
              disabled={full}
            />
            <Button disabled={full} onClick={() => void run(online.addBot(botLevel))}>
              Add a bot
            </Button>
          </div>
        )}
        {isHost && (
          <Segmented
            label="Room"
            value={room.locked}
            options={[
              { value: false, label: 'Open to join' },
              { value: true, label: 'Locked' },
            ]}
            onChange={(locked) => void run(online.update({ locked }))}
          />
        )}
      </Panel>

      <Panel glass className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-col">
            <h2 className="text-xl">House rules</h2>
            {!isHost && (
              <span className="text-sm text-text-muted">Set by {host?.name ?? 'the host'}</span>
            )}
          </div>
          <Button variant="ghost" className="text-text-muted" onClick={() => setRulesOpen(true)}>
            How to play
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {RULE_FIELDS.map((field) => (
            <div key={field.key} className="flex flex-col gap-1">
              <Segmented
                label={field.label}
                value={room.config[field.key]}
                options={field.options}
                disabled={!isHost}
                onChange={(v) => setRule(field.key, v)}
              />
              {field.hint && <p className="text-xs text-text-muted">{field.hint}</p>}
            </div>
          ))}
        </div>
      </Panel>

      <RulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />

      <DisplayPrefs prefs={prefs} onPrefsChange={onPrefsChange} showReactions />

      {error && (
        <Pill tone="danger" icon={<AlertIcon />} className="self-start whitespace-normal">
          <span role="alert">{error}</span>
        </Pill>
      )}

      {/* A solid bar, so the settings scroll under it instead of showing through. */}
      <div className="sticky bottom-0 z-10 -mx-4 mt-auto bg-linear-to-t from-lounge from-60% to-transparent px-4 pt-6 pb-safe">
        {isHost ? (
          <Button
            variant="primary"
            size="lg"
            className={`w-full disabled:font-sans disabled:text-base disabled:font-semibold disabled:tracking-normal disabled:normal-case ${tooFew ? '' : 'shadow-2xl'}`}
            disabled={tooFew}
            onClick={() => void run(online.start())}
          >
            {tooFew ? 'Add a bot or invite a friend' : 'Deal'}
          </Button>
        ) : (
          <p className="rounded-xl border border-panel-border bg-panel p-4 text-center text-text-muted">
            Waiting for {host?.name ?? 'the host'} to deal…
          </p>
        )}
      </div>
    </main>
  );
}

function SeatRow({
  seat,
  room,
  isHost,
  onLevel,
  onKick,
  onMakeHost,
}: {
  seat: SeatView;
  room: RoomView;
  isHost: boolean;
  onLevel: (level: BotLevel) => void;
  onKick: () => void;
  onMakeHost: () => void;
}) {
  const you = seat.id === room.you;
  const seatIsHost = seat.id === room.hostId;

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: -6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.15 } }}
      transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
      className="flex flex-wrap items-center gap-2 rounded-xl bg-panel-raised px-3 py-2"
    >
      <span className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
        <Avatar index={seat.avatar} bot={seat.kind === 'bot'} className="size-9" />
        <span className="truncate">{seat.name}</span>
        {seatIsHost && <CrownIcon className="shrink-0 text-gold" title="Host" />}
        {you && <span className="text-sm font-normal text-text-muted">(you)</span>}
        {seat.kind === 'human' && (
          <StatusDot
            tone={seat.connected ? 'ok' : 'down'}
            label={seat.connected ? 'Ready' : 'Offline'}
            className="ml-auto shrink-0"
          />
        )}
      </span>

      {seat.kind === 'bot' &&
        seat.botLevel &&
        (isHost ? (
          <Segmented
            label={`${seat.name}'s level`}
            hideLabel
            className="order-last w-full sm:order-none sm:w-64"
            value={seat.botLevel}
            options={LEVEL_OPTIONS}
            onChange={onLevel}
          />
        ) : (
          <span className="text-sm text-text-muted">{LEVEL_LABELS[seat.botLevel]}</span>
        ))}

      {isHost && seat.kind === 'human' && !you && (
        <Button variant="ghost" onClick={onMakeHost}>
          Make host
        </Button>
      )}
      {isHost && !you && (
        <button
          type="button"
          aria-label={`Remove ${seat.name}`}
          onClick={onKick}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-text-muted transition-[transform,background-color,color] duration-150 ease-out hover:bg-panel hover:text-text active:scale-[0.97]"
        >
          <CloseIcon />
        </button>
      )}
    </motion.li>
  );
}
