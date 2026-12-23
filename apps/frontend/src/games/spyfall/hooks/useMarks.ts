import { useEffect, useState } from 'react';
import { loadMarks, marksKey, pruneMarks, saveMarks, type Marks } from '../lib/marks';

/** Repères du joueur pour la manche en cours, remis à zéro à la suivante. */
export function useMarks(roundId: string | undefined, playerId: string | null) {
  const key = roundId && playerId ? marksKey(roundId, playerId) : null;
  const [state, setState] = useState(() => ({ key, marks: loadMarks(key) }));
  // Nouvelle manche : relu pendant le rendu, sans montrer les anciens repères.
  if (state.key !== key) {
    setState({ key, marks: loadMarks(key) });
  }

  useEffect(() => {
    if (roundId) pruneMarks(roundId);
  }, [roundId]);

  function toggle(field: keyof Marks, value: string) {
    const list = state.marks[field];
    const marks = {
      ...state.marks,
      [field]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value],
    };
    setState({ key, marks });
    if (key) saveMarks(key, marks);
  }

  return {
    ...state.marks,
    toggleSuspect: (id: string) => toggle('suspects', id),
    toggleLocation: (name: string) => toggle('crossed', name),
  };
}
