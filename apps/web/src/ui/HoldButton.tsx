import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, type ButtonSize, type ButtonVariant } from './Button';

export interface HoldButtonProps {
  /** Runs once the button has been held for `holdMs`. */
  onConfirm: () => void;
  holdMs?: number;
  disabled?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  /** Screen-reader name, e.g. "Hold to call Show". */
  'aria-label'?: string;
  children: ReactNode;
}

/**
 * A button you press and hold to confirm, for moves that are easy to make by accident.
 *
 * - Pointer: hold for `holdMs` while a fill sweeps across. Let go early and it snaps back, fast.
 * - Keyboard: holding Enter or Space works the same way.
 * - Assistive tech (a click with no pointer or key behind it): the first activation asks
 *   "Confirm?", and a second one within 3 s confirms.
 */
export function HoldButton({
  onConfirm,
  holdMs = 750,
  disabled = false,
  variant = 'primary',
  size = 'lg',
  className = '',
  children,
  ...rest
}: HoldButtonProps) {
  const [holding, setHolding] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const keyHeld = useRef(false);

  useEffect(() => () => clearTimeout(timer.current), []);
  // A disabled button can't be mid-hold: drop any pending confirm. The fill and the
  // "Confirm?" label follow from `disabled` below, so no state needs resetting here.
  useEffect(() => {
    if (disabled) clearTimeout(timer.current);
  }, [disabled]);
  const filling = holding && !disabled;
  const asking = confirming && !disabled;

  function start() {
    if (disabled) return;
    clearTimeout(timer.current);
    setHolding(true);
    timer.current = setTimeout(() => {
      setHolding(false);
      keyHeld.current = false;
      onConfirm();
    }, holdMs);
  }

  function cancel() {
    clearTimeout(timer.current);
    setHolding(false);
  }

  const isHoldKey = (event: KeyboardEvent) => event.key === 'Enter' || event.key === ' ';

  return (
    <Button
      variant={variant}
      size={size}
      disabled={disabled}
      aria-label={asking ? 'Confirm Show' : rest['aria-label']}
      className={`relative overflow-hidden ${className}`}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        start();
      }}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onKeyDown={(event) => {
        if (!isHoldKey(event)) return;
        // Stop the browser's own click, so a tap of the key doesn't confirm.
        event.preventDefault();
        if (event.repeat) return;
        keyHeld.current = true;
        start();
      }}
      onKeyUp={(event) => {
        if (!isHoldKey(event)) return;
        event.preventDefault();
        keyHeld.current = false;
        cancel();
      }}
      onClick={(event) => {
        // detail > 0: a real pointer click, handled by the hold. detail 0 with no key held:
        // a screen reader or switch activated it, so fall back to asking twice.
        if (event.detail > 0 || keyHeld.current) return;
        if (asking) {
          setConfirming(false);
          onConfirm();
        } else {
          setConfirming(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setConfirming(false), 3000);
        }
      }}
      onContextMenu={(event) => event.preventDefault()}
    >
      <span
        aria-hidden
        className="absolute inset-0 bg-card-face/50"
        style={{
          clipPath: filling ? 'inset(0 0 0 0)' : 'inset(0 100% 0 0)',
          // Slow and linear while you decide; quick to let go.
          transition: filling
            ? `clip-path ${holdMs}ms linear`
            : 'clip-path 200ms cubic-bezier(0.23, 1, 0.32, 1)',
        }}
      />
      <span className="relative">{asking ? 'Confirm?' : children}</span>
    </Button>
  );
}
