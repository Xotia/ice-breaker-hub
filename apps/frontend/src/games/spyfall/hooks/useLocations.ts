import { useEffect, useState } from 'react';
import { getLocations } from '../services/api';

/** Les lieux possibles, par ordre alphabétique, avec reprise en cas d'échec. */
export function useLocations() {
  const [locations, setLocations] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getLocations()
      .then((list) => {
        if (active) setLocations([...list].sort((a, b) => a.localeCompare(b, 'fr')));
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  function retry() {
    setFailed(false);
    setAttempt((n) => n + 1);
  }

  return { locations, failed, retry };
}
