import { useEffect, useId, useRef } from "react";

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** Affiche la confirmation avant l'annulation ; le focus reste sur l'annulation. */
  confirmFirst?: boolean;
  /** Troisième issue facultative (ex : « Quitter quand même »), jamais déclenchée par Échap. */
  extraLabel?: string;
  onExtra?: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Boîte de confirmation modale (élément `<dialog>` natif : le reste de la page
 * devient inerte et le focus reste dans la boîte). À monter seulement quand elle
 * doit s'afficher. Le focus arrive sur « Annuler » (l'action sûre), Échap et un
 * appui hors de la boîte annulent, et le focus retourne au bouton d'origine.
 */
export default function ConfirmDialog({
  title,
  message,
  confirmLabel,
  cancelLabel = "Annuler",
  confirmFirst = false,
  extraLabel,
  onExtra,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const messageId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    cancelRef.current?.focus();
    return () => {
      dialog?.close();
      opener?.focus?.();
    };
  }, []);

  const confirm = (
    <button type="button" className="btn btn-danger" onClick={onConfirm}>
      {confirmLabel}
    </button>
  );

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-labelledby={titleId}
      aria-describedby={messageId}
      onCancel={(event) => {
        // Échap : c'est l'état du parent qui ferme la boîte.
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <h2 id={titleId} className="confirm-dialog-title">
        {title}
      </h2>
      <p id={messageId}>{message}</p>
      <div className="confirm-dialog-actions">
        {confirmFirst && confirm}
        <button
          ref={cancelRef}
          type="button"
          className="btn btn-ghost"
          onClick={onCancel}
        >
          {cancelLabel}
        </button>
        {extraLabel && onExtra && (
          <button type="button" className="btn btn-ghost" onClick={onExtra}>
            {extraLabel}
          </button>
        )}
        {!confirmFirst && confirm}
      </div>
    </dialog>
  );
}
