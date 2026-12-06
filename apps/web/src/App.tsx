import { ENGINE_VERSION } from '@least-count/engine';

// Placeholder shell. Phase 3 adds the design system; Phase 4 adds the real screens.
export function App() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-2 bg-[#0D1210] text-[#F4F1E8]">
      <h1 className="text-4xl font-extrabold tracking-tight">Least Count</h1>
      <p className="text-sm text-[#A3ADA8]">engine v{ENGINE_VERSION}</p>
    </main>
  );
}
