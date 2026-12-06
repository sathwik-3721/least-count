import { useId, type KeyboardEvent } from 'react';
import { motion } from 'motion/react';

export interface SegmentedProps<T> {
  label: string;
  /** Hide the visible label (it stays available to screen readers). */
  hideLabel?: boolean;
  value: T;
  options: readonly { readonly value: T; readonly label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * A row of mutually exclusive options (a radio group), with arrow-key navigation. The selected
 * pill slides between options (a shared layoutId per group), so you see the choice move.
 */
export function Segmented<T>({
  label,
  hideLabel = false,
  value,
  options,
  onChange,
  disabled = false,
  className = '',
}: SegmentedProps<T>) {
  const labelId = useId();
  const thumbId = useId();
  const selectedIndex = options.findIndex((o) => o.value === value);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step || disabled) return;
    event.preventDefault();
    const next = options[(selectedIndex + step + options.length) % options.length]!;
    onChange(next.value);
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons[options.indexOf(next)]?.focus();
  }

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <span id={labelId} className={hideLabel ? 'sr-only' : 'text-sm text-text-muted'}>
        {label}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        onKeyDown={onKeyDown}
        className="flex rounded-xl border border-panel-border bg-bg p-1"
      >
        {options.map((option, i) => {
          const checked = i === selectedIndex;
          return (
            <button
              key={String(option.value)}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked || (selectedIndex < 0 && i === 0) ? 0 : -1}
              disabled={disabled}
              onClick={() => onChange(option.value)}
              className={`numeric relative min-h-11 flex-1 cursor-pointer rounded-lg px-2 text-sm font-semibold whitespace-nowrap transition-[color,background-color,transform] duration-150 ease-out enabled:active:scale-[0.97] disabled:cursor-not-allowed ${
                // Disabled stays solid (see Button): muted text, and a grey thumb.
                checked
                  ? disabled
                    ? 'text-text'
                    : 'text-on-primary'
                  : disabled
                    ? 'text-text-muted'
                    : 'text-text hover:bg-panel-raised'
              }`}
            >
              {checked && (
                <motion.span
                  layoutId={thumbId}
                  aria-hidden
                  className={`absolute inset-0 rounded-lg ${disabled ? 'bg-panel-border' : 'bg-primary'}`}
                  transition={{ type: 'spring', duration: 0.3, bounce: 0 }}
                />
              )}
              <span className="relative">{option.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
