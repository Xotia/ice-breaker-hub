import { useState } from "react";
import type { RoleAssignment, Room } from "@when-i-dream/shared";
import { ROLE_LABELS } from "../roleInfo";
import { SideIcon } from "./SideIcon";

interface RoleScreenProps {
  room: Room;
  role: RoleAssignment | null;
  myId: string | null;
  onReady: () => void;
}

const SPIRIT_BLURB: Record<Exclude<RoleAssignment["role"], "dreamer">, string> = {
  fairy: "Tu veux que le Rêveur devine correctement l'Élément.",
  boogeyman: "Tu veux que le Rêveur se trompe ou ne devine pas.",
  sandman:
    "Tu gagnes des points si les cartes Fée et Croquemitaine s'équilibrent en fin de manche.",
};

export function RoleScreen({ room, role, myId, onReady }: RoleScreenProps) {
  const [ready, setReady] = useState(false);

  function handleReady(): void {
    setReady(true);
    onReady();
  }

  const dreamer = room.players.find((p) => p.id === room.dreamerId);
  const arbiter = room.players.find((p) => p.id === room.arbiterId);

  return (
    <div className="role">
      {!role && (
        <p className="role__loading">En attente de ton rôle. Revenu en cours de manche, tu reprends à la suivante.</p>
      )}

      {dreamer && (
        <p className="role__dreamer-announce">
          {role?.role === "dreamer"
            ? "C'est ton tour d'être le Rêveur !"
            : `${dreamer.name} est le Rêveur de cette manche.`}
        </p>
      )}

      {role && role.role === "dreamer" && (
        <>
          <span
            className="role__badge role__badge--dreamer"
            data-testid="role-badge"
            data-role="dreamer"
          >
            Rêveur
          </span>
          <p className="role__title">Tu es le Rêveur, mets ton masque</p>
        </>
      )}

      {role && role.role !== "dreamer" && (
        <>
          <span
            className={
              role.role === "fairy" || role.role === "boogeyman"
                ? `role__badge role__badge--${role.role}`
                : "role__badge"
            }
            data-testid="role-badge"
            data-role={role.role}
          >
            {(role.role === "fairy" || role.role === "boogeyman") && <SideIcon side={role.role} />}
            {ROLE_LABELS[role.role]}
          </span>
          <p className="role__title">{SPIRIT_BLURB[role.role]}</p>
          <p className="role__word" data-testid="role-word">
            {role.dreamWord}
          </p>
        </>
      )}

      {role && arbiter && (
        <p className="role__dreamer-announce" data-testid="role-arbiter">
          {arbiter.id === myId
            ? "Tu es l'arbitre pour toute la nuit : tu garderas les boutons."
            : `Arbitre de la nuit : ${arbiter.name}.`}
        </p>
      )}

      <button
        type="button"
        className="button button--primary"
        disabled={ready || !role}
        onClick={handleReady}
        data-testid="role-ready-button"
      >
        Prêt
      </button>

      <p className="role__ready-count" data-testid="role-ready-count">
        {room.readyPlayerIds.length} /{" "}
        {room.players.filter((p) => p.connection !== "left").length} joueurs prêts
      </p>
    </div>
  );
}
