import type { Prefs, TableOrientation, TableTheme } from '../game/storage';
import { Card, CARD_BACK_NAMES, CARD_BACKS, Panel, Segmented } from '../ui';

const TABLE_OPTIONS: { value: TableTheme; label: string }[] = [
  { value: 'felt', label: 'Classic Felt' },
  { value: 'vip', label: 'VIP Lounge' },
];

const ORIENTATION_OPTIONS: { value: TableOrientation; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'portrait', label: 'Portrait' },
  { value: 'landscape', label: 'Landscape' },
];

export interface DisplayPrefsProps {
  prefs: Prefs;
  onPrefsChange: (prefs: Prefs) => void;
  /** Online: also offer to mute other players' emoji reactions. */
  showReactions?: boolean;
}

/** "Your display": personal settings that only change how this device draws the table. */
export function DisplayPrefs({ prefs, onPrefsChange, showReactions = false }: DisplayPrefsProps) {
  return (
    <Panel glass className="flex flex-col gap-4">
      <h2 className="text-xl">Your display</h2>
      <Segmented
        label="Table"
        value={prefs.tableTheme}
        options={TABLE_OPTIONS}
        onChange={(tableTheme) => onPrefsChange({ ...prefs, tableTheme })}
      />
      <Segmented
        label="Table orientation (phones)"
        value={prefs.orientation}
        options={ORIENTATION_OPTIONS}
        onChange={(orientation) => onPrefsChange({ ...prefs, orientation })}
      />
      <Segmented
        label="Four-color deck (green clubs, blue diamonds)"
        value={prefs.fourColor}
        options={[
          { value: false, label: 'Off' },
          { value: true, label: 'On' },
        ]}
        onChange={(fourColor) => onPrefsChange({ ...prefs, fourColor })}
      />
      <Segmented
        label="Mark cards that match the pile"
        value={prefs.matchMarks}
        options={[
          { value: false, label: 'Off' },
          { value: true, label: 'On' },
        ]}
        onChange={(matchMarks) => onPrefsChange({ ...prefs, matchMarks })}
      />
      <fieldset>
        <legend className="mb-2 text-sm text-text-muted">Card back</legend>
        <div className="flex gap-3">
          {CARD_BACKS.map((back) => (
            <label
              key={back}
              className={`flex flex-1 cursor-pointer flex-col items-center gap-1.5 rounded-xl border p-2 text-xs transition-[border-color,scale] duration-150 ease-out active:scale-97 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-valid ${
                prefs.cardBack === back
                  ? 'border-gold text-text'
                  : 'border-panel-border text-text-muted hover:border-text-muted'
              }`}
            >
              <input
                type="radio"
                name="card-back"
                value={back}
                checked={prefs.cardBack === back}
                onChange={() => onPrefsChange({ ...prefs, cardBack: back })}
                className="sr-only"
              />
              <Card faceDown back={back} size="sm" />
              <span className="text-center font-semibold">{CARD_BACK_NAMES[back]}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {showReactions && (
        <Segmented
          label="Other players' emoji reactions"
          value={prefs.muteReactions}
          options={[
            { value: false, label: 'Show' },
            { value: true, label: 'Mute' },
          ]}
          onChange={(muteReactions) => onPrefsChange({ ...prefs, muteReactions })}
        />
      )}
    </Panel>
  );
}
