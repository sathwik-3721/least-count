import { useId } from 'react';
import { Avatar } from './Avatar';
import { AVATARS } from './avatars';

export interface AvatarPickerProps {
  value: number;
  onChange: (index: number) => void;
}

/** The 12 avatars as a radio group: arrow keys move between them, the choice gets a gold ring. */
export function AvatarPicker({ value, onChange }: AvatarPickerProps) {
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold text-text-muted">Your avatar</legend>
      <div className="grid grid-cols-6 gap-2">
        {AVATARS.map((look, i) => (
          <label
            key={look.name}
            className="relative grid cursor-pointer place-items-center rounded-full transition-transform duration-150 ease-out active:scale-97 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-valid"
          >
            <input
              type="radio"
              name={name}
              value={i}
              checked={value === i}
              onChange={() => onChange(i)}
              aria-label={`Avatar ${i + 1}: ${look.name}`}
              className="sr-only"
            />
            <Avatar index={i} active={value === i} className="size-10 sm:size-11" />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
