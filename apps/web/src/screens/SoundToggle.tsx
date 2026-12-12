import { Button, MutedIcon, SoundIcon } from '../ui';

/** Sound on or off, on the table and on Home. The icon shows the state; `aria-pressed` says it. */
export function SoundToggle({
  on,
  onChange,
  className = '',
}: {
  on: boolean;
  onChange: (on: boolean) => void;
  className?: string;
}) {
  return (
    <Button
      variant="ghost"
      aria-label="Sound"
      aria-pressed={on}
      title={on ? 'Sound on' : 'Sound off'}
      onClick={() => onChange(!on)}
      className={`text-xl ${className}`}
    >
      {on ? <SoundIcon /> : <MutedIcon />}
    </Button>
  );
}
