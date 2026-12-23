// Règle d'accusation, en salle d'attente : l'hôte la choisit, les autres la
// voient. Le serveur contrôle la valeur et la diffuse (`config-updated`).

import { SPYFALL_RULES, SpyfallEvents, type SpyfallRule } from '@spyfall/shared';
import { socket } from '../services/socket';

interface Props {
  rule: SpyfallRule;
  isHost: boolean;
}

const RULES: Record<SpyfallRule, { name: string; help: string }> = {
  'until-found': {
    name: "Jusqu'à trouver l'imposteur",
    help: 'Un innocent accusé est éliminé et la discussion reprend ; l’imposteur gagne s’il reste seul avec un innocent.',
  },
  single: {
    name: 'Une seule accusation',
    help: 'La manche se joue sur un seul vote, que l’accusé soit l’imposteur ou non.',
  },
};

const TITLE = "Règle d'accusation";

export default function RuleSetting({ rule, isHost }: Props) {
  if (!isHost) {
    return (
      <section className="card">
        <span className="field-label">{TITLE}</span>
        <p>{RULES[rule].name}</p>
        <p className="hint">{RULES[rule].help}</p>
      </section>
    );
  }

  return (
    <section className="card">
      <fieldset className="sf-rule">
        <legend className="field-label">{TITLE}</legend>
        {SPYFALL_RULES.map((choice) => (
          <label key={choice} className="sf-rule-choice">
            <input
              type="radio"
              name="sf-rule"
              checked={rule === choice}
              onChange={() => socket.emit(SpyfallEvents.SET_CONFIG, { rule: choice })}
            />
            <span>
              <strong>{RULES[choice].name}</strong>
              <span>{RULES[choice].help}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </section>
  );
}
