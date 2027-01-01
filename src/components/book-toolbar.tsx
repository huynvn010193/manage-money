import type { ReactNode } from 'react';

export function BookToolbar({ children }: { children: ReactNode }) {
  return (
    <div className="toolbar flex flex-wrap items-center justify-between gap-3">
      <h1>Sổ thu chi</h1>
      <div className="flex flex-wrap items-center gap-3">{children}</div>
    </div>
  );
}
