import { useEffect, useState } from "react";

/** A button appearing under the thumb must not catch a tap meant for something else
 *  (same delay as the arbiter's word buttons). */
const APPEAR_LOCK_MS = 800;

export function BarButton({
  label,
  onClick,
  testId,
}: {
  label: string;
  onClick: () => void;
  testId: string;
}) {
  const [locked, setLocked] = useState(true);

  useEffect(() => {
    const timeout = setTimeout(() => setLocked(false), APPEAR_LOCK_MS);
    return () => clearTimeout(timeout);
  }, []);

  return (
    <button
      type="button"
      className="button button--primary button--large"
      disabled={locked}
      onClick={onClick}
      data-testid={testId}
    >
      {label}
    </button>
  );
}
