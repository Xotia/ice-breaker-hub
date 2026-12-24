// Messages communs aux écrans d'une partie : coupure, erreur, nouvel hôte.

import { useEffect } from "react";
import ConnectionOverlay from "../../../hub/ConnectionOverlay";
import HostChangeNotice from "../../../hub/HostChangeNotice";
import { connection } from "../services/socket";
import { useGameStore } from "../store/gameStore";

const ERROR_MS = 5000;

export default function RoomNotices() {
  const errorMessage = useGameStore((s) => s.errorMessage);
  const hostNotice = useGameStore((s) => s.hostNotice);
  const setError = useGameStore((s) => s.setError);

  useEffect(() => {
    if (!errorMessage) return;
    const timer = setTimeout(() => setError(null), ERROR_MS);
    return () => clearTimeout(timer);
  }, [errorMessage, setError]);

  return (
    <>
      <ConnectionOverlay connection={connection} />
      {errorMessage && (
        <p className="error" role="alert">
          {errorMessage}
        </p>
      )}
      <HostChangeNotice
        visible={hostNotice}
        onDismiss={() => useGameStore.getState().dismissHostNotice()}
      />
    </>
  );
}
