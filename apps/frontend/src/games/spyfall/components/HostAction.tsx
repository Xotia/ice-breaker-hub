// Bouton de l'hôte qui coupe court à une phase, après confirmation.

import { useState } from 'react';
import ConfirmDialog from '../../../hub/ConfirmDialog';

interface Props {
  label: string;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

export default function HostAction({ label, title, message, confirmLabel, onConfirm }: Props) {
  const [asking, setAsking] = useState(false);

  return (
    <>
      <button type="button" className="btn" onClick={() => setAsking(true)}>
        {label}
      </button>
      {asking && (
        <ConfirmDialog
          title={title}
          message={message}
          confirmLabel={confirmLabel}
          onConfirm={() => {
            setAsking(false);
            onConfirm();
          }}
          onCancel={() => setAsking(false)}
        />
      )}
    </>
  );
}
