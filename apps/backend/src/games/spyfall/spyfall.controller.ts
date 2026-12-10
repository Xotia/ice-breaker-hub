import { Controller, Get } from '@nestjs/common';
import { SPYFALL_LOCATIONS } from './data/spyfall-locations';

/**
 * Endpoints REST publics du jeu Spyfall.
 *
 * La liste des lieux n'est pas secrète (elle est de toute façon connue de tous les
 * joueurs pendant la partie) : on l'expose en lecture seule pour alimenter la
 * devinette bonus de l'imposteur (étape 9) et, plus tard, l'aide à la discussion.
 */
@Controller('api/spyfall')
export class SpyfallController {
  /**
   * Noms de tous les lieux possibles (sans les activités, non nécessaires ici),
   * par ordre alphabétique : l'imposteur cherche le sien dans une longue liste.
   */
  @Get('locations')
  getLocations(): string[] {
    return SPYFALL_LOCATIONS.map((location) => location.name).sort((a, b) =>
      a.localeCompare(b, 'fr'),
    );
  }
}
