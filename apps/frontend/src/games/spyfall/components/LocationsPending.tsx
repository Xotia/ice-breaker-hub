// Liste des lieux pas encore là : chargement en cours, ou échec à réessayer.

interface Props {
  failed: boolean;
  onRetry: () => void;
}

export default function LocationsPending({ failed, onRetry }: Props) {
  if (!failed) {
    return <p className="hint">Chargement des lieux…</p>;
  }
  return (
    <>
      <p className="hint" role="alert">
        La liste des lieux n'a pas pu être chargée.
      </p>
      <button type="button" className="btn" onClick={onRetry}>
        Réessayer
      </button>
    </>
  );
}
