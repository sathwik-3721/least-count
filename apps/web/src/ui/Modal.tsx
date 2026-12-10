import { useEffect, useId, useRef, type ReactNode } from 'react';
import { CloseIcon } from './icons';

export interface ModalProps {
  open: boolean;
  title: ReactNode;
  /** Called on Escape, the close button, or a backdrop click. Leave out for a modal that must be answered. */
  onClose?: () => void;
  /** Buttons along the bottom. */
  actions?: ReactNode;
  children: ReactNode;
}

/**
 * Built on the native <dialog>, which gives focus trapping, Escape handling and the top layer
 * for free.
 */
export function Modal({ open, title, onClose, actions, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // Escape: let the parent decide, so `open` stays the single source of truth.
        event.preventDefault();
        onClose?.();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
      className="modal m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-panel-border bg-panel p-0 text-text shadow-2xl"
    >
      <div className="flex flex-col gap-4 p-5 landscape-short:gap-3 landscape-short:p-4">
        <header className="flex items-start justify-between gap-4">
          <h2 id={titleId} className="text-2xl">
            {title}
          </h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-m-2 grid size-12 shrink-0 cursor-pointer place-items-center rounded-xl text-text-muted transition-[transform,background-color,color] duration-150 ease-out hover:bg-panel-raised hover:text-text active:scale-[0.97]"
            >
              <CloseIcon className="text-xl" />
            </button>
          )}
        </header>
        <div>{children}</div>
        {actions && <footer className="flex flex-wrap justify-end gap-3">{actions}</footer>}
      </div>
    </dialog>
  );
}
