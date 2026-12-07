// Bannière transitoire affichée entre VOTE et la phase suivante : rappelle qui
// vient d'être éliminé (ou l'égalité). S'efface automatiquement après quelques
// secondes ou au clic — la phase a déjà changé côté serveur au moment où cette
// bannière s'affiche, elle n'a donc pas besoin de sa propre branche de phase
// (voir GamePage).

import { useEffect } from 'react';
import type { IPlayer } from '@undercover/shared';
import { useGameStore } from '../store/gameStore';

const AUTO_DISMISS_MS = 6000;

const ROLE_LABELS: Record<string, string> = {
  CIVILIAN: 'un Civil',
  UNDERCOVER: 'un Undercover',
  MRWHITE: 'Mr. White',
};

interface Props {
  players: IPlayer[];
}

export default function VoteResolvedBanner({ players }: Props) {
  const voteResolved = useGameStore((s) => s.voteResolved);
  const setVoteResolved = useGameStore((s) => s.setVoteResolved);

  useEffect(() => {
    if (!voteResolved) return;
    const timer = setTimeout(() => setVoteResolved(null), AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [voteResolved, setVoteResolved]);

  if (!voteResolved) return null;

  const eliminated = players.find(
    (p) => p.id === voteResolved.eliminatedPlayerId,
  );

  return (
    <div className="vote-resolved-banner" role="status">
      {voteResolved.tie || !eliminated ? (
        <span>Égalité : personne n'est éliminé.</span>
      ) : (
        <span>
          <strong>{eliminated.pseudo}</strong> est éliminé — c'était{' '}
          {voteResolved.roleOfEliminated
            ? (ROLE_LABELS[voteResolved.roleOfEliminated] ?? 'un rôle inconnu')
            : 'un rôle inconnu'}
          .
        </span>
      )}
      <button
        type="button"
        className="error-banner-close"
        aria-label="Fermer"
        onClick={() => setVoteResolved(null)}
      >
        ✕
      </button>
    </div>
  );
}
