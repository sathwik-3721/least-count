import { RULE_OPTIONS, type RuleConfig } from '@least-count/engine';

type RuleKey = keyof RuleConfig;

export interface RuleField<K extends RuleKey = RuleKey> {
  readonly key: K;
  readonly label: string;
  readonly hint?: string;
  readonly options: readonly { readonly value: RuleConfig[K]; readonly label: string }[];
}

function field<K extends RuleKey>(
  key: K,
  label: string,
  optionLabel: (value: RuleConfig[K]) => string,
  hint?: string,
): RuleField<K> {
  const options = (RULE_OPTIONS[key] as unknown as readonly RuleConfig[K][]).map((value) => ({
    value,
    label: optionLabel(value),
  }));
  return hint ? { key, label, hint, options } : { key, label, options };
}

/** The host settings in display order, with the wording from plan.md §3. */
export const RULE_FIELDS: readonly RuleField[] = [
  field(
    'showLimit',
    'Show limit',
    (v) => (v === 'any' ? 'Any' : `≤ ${v}`),
    'Highest hand total that may call Show',
  ),
  field('eliminationScore', 'Elimination score', String),
  field('cardsPerPlayer', 'Cards dealt', String),
  field('faceCardValues', 'J, Q, K worth', (v) => (v === 'flat' ? '10 each' : '11 / 12 / 13')),
  field('wrongShowPenalty', 'Bad Show penalty', (v) => (v === 'double' ? 'Double hand' : `+${v}`)),
  field(
    'tiedShowContinues',
    'Tied Show',
    (v) => (v ? 'Play continues' : 'Bad Show'),
    'When the caller ties the lowest other hand',
  ),
  field('openJokerScope', 'Open Joker wild for', (v) =>
    v === 'allSuits' ? 'All 4 suits' : 'Same color',
  ),
  field(
    'reentry',
    'Re-entry',
    (v) => (v ? 'On' : 'Off'),
    'Once per match, at the highest active score',
  ),
  field('turnTimerSeconds', 'Turn timer', (v) => (v === 0 ? 'Off' : `${v}s`)),
  field(
    'showPickups',
    'Picked-up cards',
    (v) => (v ? 'Shown' : 'Hidden'),
    'Show cards taken from the open pile on that seat, or make players remember them',
  ),
] as RuleField[];

export function ruleValueLabel<K extends RuleKey>(key: K, value: RuleConfig[K]): string {
  const f = RULE_FIELDS.find((x) => x.key === key)!;
  return f.options.find((o) => o.value === value)?.label ?? String(value);
}
