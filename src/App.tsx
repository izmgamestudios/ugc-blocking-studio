// src/App.tsx
import { useState } from 'react';
import { FloorPlan, type Selection } from './components/FloorPlan';
import { Inspector } from './components/Inspector';
import { house } from './lib/house';

export function App() {
  const [selection, setSelection] = useState<Selection>(null);

  return (
    <div className="app">
      <header className="app-header">
        <div>
          <p className="eyebrow">Previz · v{house.version}</p>
          <h1>UGC Blocking Studio</h1>
        </div>
        <p className="muted header-meta">
          {house.house.name} · ~{house.house.totalAreaM2} m² · A geniş · B orta · C detay
        </p>
      </header>
      <main className="layout">
        <section className="plan-wrap" aria-label="Kat planı">
          <FloorPlan selection={selection} onSelect={setSelection} />
          <ul className="legend" aria-label="Açı lejantı">
            {(['A', 'B', 'C'] as const).map((l) => (
              <li key={l}>
                <span className={`badge mark-${l}`}>{l}</span>
                {house.angleSystem[l].shot} · {house.angleSystem[l].lensMm35Equiv} mm
              </li>
            ))}
          </ul>
        </section>
        <aside className="inspector" aria-live="polite">
          <Inspector selection={selection} onSelect={setSelection} />
        </aside>
      </main>
    </div>
  );
}
