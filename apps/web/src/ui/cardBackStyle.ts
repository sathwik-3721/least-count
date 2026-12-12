import { createContext } from 'react';

/** The three card-back designs a player can choose (Display preferences). */
export type CardBackStyle = 'emerald' | 'midnight' | 'burgundy';
export const CARD_BACKS: readonly CardBackStyle[] = ['emerald', 'midnight', 'burgundy'];
export const CARD_BACK_NAMES: Record<CardBackStyle, string> = {
  emerald: 'Emerald Royale',
  midnight: 'Midnight Gold',
  burgundy: 'Royal Burgundy',
};

/** Every face-down `<Card>` reads its design from here; App provides the player's choice. */
export const CardBackContext = createContext<CardBackStyle>('emerald');
