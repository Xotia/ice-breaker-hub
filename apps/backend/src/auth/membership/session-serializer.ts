import { Injectable } from '@nestjs/common';

/**
 * File d'exécution par session : les tâches d'une même session s'exécutent une
 * à une, dans l'ordre d'arrivée, celles de sessions différentes en parallèle.
 * Les gateways y passent tout ce qui modifie l'état d'une partie (jointure,
 * coupure, départ, fin, actions de jeu, passation de l'hôte), pour qu'aucun
 * gestionnaire ne lise un état que l'autre est en train de changer.
 *
 * Non réentrante : une tâche ne doit pas rappeler `run` pour sa propre session.
 * Une tâche qui échoue rejette son propre appel sans bloquer la suivante.
 */
@Injectable()
export class SessionSerializer {
  private readonly tails = new Map<string, Promise<unknown>>();

  run<T>(sessionId: string, task: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(sessionId) ?? Promise.resolve();
    const result = previous.then(task, task);
    const tail = result.catch(() => undefined);
    this.tails.set(sessionId, tail);
    void tail.then(() => {
      if (this.tails.get(sessionId) === tail) {
        this.tails.delete(sessionId);
      }
    });
    return result;
  }
}
