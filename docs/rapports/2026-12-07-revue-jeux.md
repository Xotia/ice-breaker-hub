# Revue des cinq jeux existants (étape 1)

Date : 2026-12-07. Versions revues : hub `d51c50d`, When I Dream `78ef56c`.
Méthode : joueurs simulés (Chromium, 375 × 812, un contexte par joueur), base
jetable, aucune correction. Tests existants : hub 42 verts, When I Dream 30
verts et 4 parties e2e vertes.

## Verdict

| Jeu | Verdict | Joueurs | Contenu |
|---|---|---|---|
| When I Dream | Fonctionnel | 4 à 10, essayé à 4 et 8 | 180 cartes |
| Tout Pile | Fonctionnel | 2 équipes, un écran | 18 questions |
| Spyfall | À corriger | 3 et plus, essayé à 4 et 8 | 12 lieux |
| Undercover | À corriger | 3 et plus, essayé à 4, 5 et 8 | 30 paires de mots |
| Faux-Culte | Cassé sur téléphone | 2 et plus, essayé à 3 et 4 | 30 cartes |

## Résultats

| Essai | Undercover | Spyfall | Faux-Culte | Tout Pile | When I Dream |
|---|---|---|---|---|---|
| Partie ou manche complète | oui | oui | oui, sur PC | oui | oui |
| À 8 joueurs | oui | oui | non essayé | sans objet | lobby, rôles et nuit |
| Créer une partie sur téléphone | oui | oui | **non** | oui | non sans réglage |
| Coupure réseau courte | **reste bloqué** | **reste bloqué** | non essayé | sans objet | oui |
| Page rechargée | oui | oui | **partie perdue** | **partie perdue** | oui |
| Départ de l'hôte | voir ci-dessous | oui | **partie bloquée** | sans objet | oui |

## Reste à faire

### Bloquant pour le 31

1. **Undercover et Spyfall, coupure réseau** : après 6 s de coupure, le joueur
   ne reçoit plus rien et bloque les autres. Recharger la page débloque. Cause :
   `services/socket.ts` écoute `reconnect` sur le socket, événement émis par le
   seul Manager en socket.io-client 4. Rejoindre sur `connect`.
2. **Undercover, joueur parti en mode écrit** : la manche n'avance plus
   (attente de 90 s sans effet). Elle attend sans doute la description du joueur
   parti. En mode à voix haute, la partie continue. **Tranché le 2026-12-08** :
   le mode écrit est retiré (étape 3).
   **Ajout du 2026-12-08, lu dans le code, pas encore joué** : à voix haute,
   l'hôte éliminé perd le bouton « Passer au vote » (`DescriptionPanel.tsx`) et
   le serveur n'accepte que lui. Dès 4 joueurs, la manche peut rester bloquée.
3. **Faux-Culte, téléphone** : adresse `http://localhost:3000` en dur dans
   `HomePage.tsx` et `HistoryPage.tsx`.
4. **Faux-Culte, rechargement** : l'état de la partie n'est pas renvoyé au
   joueur qui revient.
5. **Faux-Culte, départ du maître de jeu** : personne ne prend la suite (60 s
   d'attente).
6. **Faux-Culte, réponses** : comparaison stricte. « truman show » est refusé
   pour « The Truman Show ». Ignorer accents, ponctuation, articles et petites
   fautes.
7. **When I Dream, adresse du serveur** : `http://localhost:3001` par défaut.
   À régler par `VITE_SERVER_URL` ou la même adresse que le hub (étape 4).

### À trancher par Kévin

- **Undercover montre son camp à chaque joueur** (« Civil », « Undercover »).
  C'est écrit ainsi dans `docs/UNDERCOVER_RULES.md`, mais dans le jeu d'origine
  un joueur ne connaît que son mot et ignore s'il est l'infiltré.
  **Tranché le 2026-12-07** : rôle visible conservé, mode « rôle caché » plus
  tard (étape 11).
- **Tout Pile** : le barème est marqué provisoire dans `config/scoring.ts`
  (3 points pile, 2 points bonne devinette).

### Confort

- Bouton « Copier » du code sans effet sur téléphone (essai de Kévin,
  2026-12-08) : le presse-papiers du navigateur exige `https`, et l'erreur est
  ignorée. Même code dans Undercover, Spyfall, Faux-Culte et les signalements de
  Tout Pile. Correction à l'étape 2.
- Contenu à étoffer : Tout Pile, Spyfall et Undercover en premier.
- Tout Pile : garder la partie en cas de rechargement.
- Undercover et Spyfall : aucun bouton pour quitter pendant une partie.
- Spyfall : le vote n'arrive qu'à la fin des 5 minutes, pas de passage anticipé.
- Faux-Culte : la réponse part vers les téléphones avec la question, visible
  par qui inspecte le réseau.
- Faux-Culte : la prise du buzzer n'est verrouillée qu'après une écriture en
  base. Aucun double gagnant en 5 essais, mais à verrouiller avant de réutiliser
  ce buzzer pour Blind Test.

## Compte rendu (R17)

- **Déroulement** : étape validée le 2026-12-08.
- **Comparaison avec le NAS** : rien de plus récent. `ice-breaker` et
  `when-i-dream` s'arrêtent au 1er août, comme le PC ; `spyfall` (2 juillet)
  précède son intégration au hub. Comparaison faite sur les dates et les
  commits, pas sur le contenu de chaque fichier. Aucun fichier Time's Up trouvé.
- **Essai de Kévin, 2026-12-08** : Undercover à 3 vrais téléphones sur le Wi-Fi.
  Manche normale, égalité, Mr. White et incidents (rechargement, écran
  verrouillé 2 minutes, mode avion 10 s) : tout a fonctionné. Le blocage après
  coupure, vu avec les joueurs simulés, ne s'est donc pas produit ; la
  correction reste prévue, la cause étant dans le code.
- **À savoir** : When I Dream a la gestion réseau la plus solide des cinq.
- **À modifier (appliqué au plan le 2026-12-08)** : étape 2, reprendre le comportement de When I Dream
  pour la reconnexion ; étape 3, ajouter les points 2, 4, 5 et 6, et étoffer
  Spyfall (25 lieux) et Undercover (80 paires).
- **À vérifier** : le barème de Tout Pile.
