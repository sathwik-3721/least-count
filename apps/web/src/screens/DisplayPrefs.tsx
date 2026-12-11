import type { Prefs, TableOrientation, TableTheme } from '../game/storage';
import { Panel, Segmented } from '../ui';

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
        label="Game sounds and haptics"
        value={prefs.soundEnabled}
        options={[{ value: true, label: 'On' }, { value: false, label: 'Off' }]}
        onChange={(soundEnabled) => onPrefsChange({ ...prefs, soundEnabled })}
      />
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
