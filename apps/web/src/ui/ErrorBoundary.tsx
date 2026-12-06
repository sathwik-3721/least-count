import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertIcon } from './icons';

interface State {
  failed: boolean;
}

/**
 * Catches a render crash anywhere below it and shows a way out, instead of a blank page.
 * A class, because React only offers error boundaries as class components.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[least-count] render crash', error, info.componentStack);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="felt flex min-h-dvh items-center justify-center px-6">
        <section
          role="alert"
          className="flex max-w-sm flex-col items-center gap-4 rounded-2xl border border-panel-border bg-panel p-6 text-center"
        >
          <AlertIcon className="text-4xl text-danger" />
          <h1 className="text-2xl">Something went wrong</h1>
          <p className="text-text-muted">
            The page hit an error. Reloading usually fixes it. If you were in an online game, you'll
            rejoin your seat.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-12 cursor-pointer rounded-xl bg-primary px-6 font-semibold text-on-primary transition-[transform,background-color] duration-150 ease-out hover:bg-primary-hover active:scale-[0.97]"
          >
            Reload
          </button>
        </section>
      </main>
    );
  }
}
