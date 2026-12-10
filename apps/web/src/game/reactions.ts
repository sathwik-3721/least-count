import type { Reaction } from '@least-count/protocol';

/** What each reaction says, for screen readers and button labels. */
export const REACTION_NAMES: Readonly<Record<Reaction, string>> = {
  '👍': 'thumbs up',
  '😂': 'laughing',
  '😮': 'surprised',
  '😬': 'grimacing',
  '🔥': 'fire',
  '👏': 'clapping',
};
