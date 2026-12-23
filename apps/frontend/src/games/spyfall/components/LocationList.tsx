// Liste dépliable des lieux possibles, à barrer pour soi. Volontairement la même
// pour l'imposteur et les innocents : le vrai lieu n'est jamais mis en avant.

import { useState } from 'react';
import LocationsPending from './LocationsPending';

interface Props {
  locations: string[];
  failed: boolean;
  onRetry: () => void;
  crossed: string[];
  onToggle: (location: string) => void;
}

export default function LocationList({ locations, failed, onRetry, crossed, onToggle }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <section className="card">
      <button
        type="button"
        className="btn"
        aria-expanded={open}
        aria-controls="spyfall-locations"
        onClick={() => setOpen(!open)}
      >
        {open ? 'Masquer la liste des lieux' : 'Afficher la liste des lieux'}
      </button>
      <div id="spyfall-locations" className="location-list" hidden={!open}>
        {locations.length === 0 ? (
          <LocationsPending failed={failed} onRetry={onRetry} />
        ) : (
          <>
            <p className="hint">Touchez un lieu pour le barrer. Visible de vous seul.</p>
            <div className="bonus-grid">
              {locations.map((location) => (
                <button
                  key={location}
                  type="button"
                  className="bonus-option"
                  aria-pressed={crossed.includes(location)}
                  onClick={() => onToggle(location)}
                >
                  {location}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
