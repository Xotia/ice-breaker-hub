---
slug: ice-breaker
titre: Ice-Breaker — jeux de soirée
phase: controle
valide: oui
cree: 2026-12-07
maj: 2026-12-24
---

# Ice-Breaker — besoin

> Les règles sont dans `REGLES.md` du dossier de suivi : en cas d'écart, c'est
> lui qui fait foi.

## Problème

Les jeux de soirée sont éparpillés : quatre dans ce hub, un dans une appli
séparée, les autres pas encore développés. Kévin veut les regrouper dans une
seule application, prête pour la soirée du Nouvel An (31 décembre 2026).

## Public visé

Les invités de la soirée, sur leur téléphone : 8 joueurs au maximum, chez
Kévin, sur son Wi-Fi.

## Exigences

- **E1** — Tous les jeux se lancent depuis une seule page d'accueil.
- **E2** — Un invité rejoint une partie depuis son téléphone, sans rien
  installer et sans compte.
- **E3** — Un téléphone verrouillé puis rallumé retrouve sa partie sans
  recharger la page.
- **E4** — Undercover se joue du lobby aux résultats, en présentiel : les
  indices se donnent à l'oral, sans saisie. L'appli distribue les rôles et les
  mots, gère les votes et révèle le rôle des éliminés.
- **E5** — Spyfall se joue du lobby aux résultats.
- **E7** — Tout Pile se joue du début aux résultats.
- **E8** — When I Dream se lance depuis l'accueil et se joue jusqu'aux scores.
- **E9** — Time's Up : trois manches avec les mêmes cartes (description libre,
  un seul mot, mime), minuteur, score par équipe.
- **E10** — Rank King : le Roi classe les joueurs selon un thème secret, les
  autres devinent le thème.
- **E11** — Qui suis-je ? : un téléphone tourné vers les autres affiche le personnage,
  minuteur, trouvé ou passé.
- **E12** — Blind Test : buzzer et scores dans l'appli, musique lancée par
  l'animateur depuis son propre lecteur.
- **E13** — Une famille en or : deux équipes, un écran d'animateur qui révèle
  les réponses, trois fautes, vol des points.
- **E17** — Dans Undercover et Spyfall, puis Faux-Culte à sa reprise, l'hôte
  peut mettre « Fin de la partie » et chaque joueur peut « Quitter la partie ». Si l'hôte quitte, le
  joueur suivant devient hôte et la partie continue.

- **E32** — Devine tête, jeu en réseau, un téléphone par joueur, tous dans la même
  pièce (demandé par Kévin le 2026-12-24, étape 23) :
  - chacun reçoit un nom différent (personne célèbre, personnage de fiction, objet,
    animal) dans les catégories choisies par l'hôte ; le nom reste affiché en grand,
    sans chrono, le téléphone posé écran vers les autres ;
  - questions à voix haute, réponses par oui ou non ; le tour de parole se gère à
    l'oral, l'appli ne l'indique pas ; l'hôte peut annoncer « On rejoue après un
    oui » (désactivé par défaut), simple rappel de la règle ;
  - le joueur touche lui-même « J'ai trouvé », avec confirmation ; son personnage ne
    change pas avant la manche suivante ;
  - la manche dure jusqu'à ce que tous les joueurs présents aient trouvé, ou que
    l'hôte la termine, puis montre le classement par ordre d'arrivée ;
  - le premier marque autant de points qu'il y avait de joueurs au début de la
    manche, chaque suivant un de moins, les autres zéro ; les points s'additionnent ;
  - un joueur parti ne bloque pas la manche ; recharger ou déverrouiller son
    téléphone rend le même personnage ; l'écran reste allumé si le téléphone le
    permet, sinon les joueurs sont prévenus.

## Hors périmètre

- Traître à bord : Kévin a le jeu physique.
- Among Us IRL, Murder Party, Moteur d'enquête.
- Pokémon Quizz et TFT Quizz avant le 31 décembre.
- Comptes, statistiques, historique entre les soirées.
- Undercover à distance, avec indices écrits (voir E16).

## Après le 31 décembre

- **E6** — Faux-Culte se joue du lobby aux résultats. En standby depuis le
  9 décembre : chaque carte doit être drôle, ce qui demande de valider les
  cartes à la main ; une génération par IA ne donnerait pas un humour de
  qualité suffisante. Reprise quand Kévin aura validé assez de cartes, sans
  étape planifiée d'ici là.
- **E14** — Undercover, mode « rôle caché » : option de l'hôte dans le lobby.
  Civils et Undercover ne voient que leur mot, sans leur camp ; Mr. White sait
  qu'il n'a pas de mot. Le mode actuel, rôle visible, reste le mode par défaut.
- **E15** — Undercover, mode « élimination secrète » : option de l'hôte dans le
  lobby, décochée par défaut. Le rôle d'un éliminé n'est révélé qu'à la fin de
  la manche. Exception proposée : Mr. White éliminé se dévoile, puisqu'il tente
  de deviner le mot.
- **E16** — Éventuel, non planifié : Undercover à distance, avec indices écrits.
- **E18** — Éventuel, non planifié : passer en `https` sur le Wi-Fi, ce qui lève
  l'exception R11. Gain : le bouton « Partager » natif du téléphone, affiché
  automatiquement, sans changer le code. Coût : un nom de domaine, un
  certificat renouvelé automatiquement, une box qui accepte un domaine
  pointant vers le réseau local. Un certificat auto-signé est exclu : écran
  d'alerte chez chaque invité.
- **E20** — L'appli est joignable hors de la maison par Tailscale, sur un port
  dédié, sans gêner les autres applis du NAS ni l'accès par le Wi-Fi (demandé
  par Kévin le 2026-12-23, étape 12 du plan).
- **E21** — Dans Spyfall, l'imposteur ne devine le lieu que s'il est démasqué par
  le vote (un innocent accusé termine ou non la manche, voir E31) ; le chrono est facultatif et réglé par l'hôte ; chaque joueur peut
  marquer ses suspects et barrer des lieux sur son écran, pour lui seul ; le lieu
  et l'activité sont affichés en grand (demandé par Kévin le 2026-12-23, étape 13).
- **E22** — Le pseudo saisi dans un jeu en réseau est repris dans les autres, When
  I Dream compris (demandé par Kévin le 2026-12-23, étape 14, pas urgent).
- **E23** — Tout Pile : interface plus vivante, questions déjà vues évitées d'une
  partie à l'autre, signalements réunis (demandé le 2026-12-23, étape 15).
- **E24** — Une famille en or : l'animateur garde sa vue pendant qu'un autre écran
  montre le tableau (demandé le 2026-12-23, étape 16, pas urgent).
- **E25** — Qui suis-je ? : répondre en penchant le téléphone, sans toucher l'écran
  (demandé le 2026-12-23, étape 17, pas urgent).
- **E26** — When I Dream : un seul joueur valide les mots pendant toute la nuit
  d'un Rêveur ; le Rêveur ne voit pas les mots pendant son récit ; ce même joueur
  coche ceux qu'il cite (demandé le 2026-12-23, précisé le même jour, étape 18).
- **E27** — Time's Up : sons de Qui suis-je ?, et cartes fixées par la manche 1 au
  lieu d'un nombre choisi (demandé le 2026-12-23, étape 19).
- **E28** — Tous les jeux ont le même bouton « Quitter », une porte, avec
  confirmation (demandé le 2026-12-23, étape 20).
- **E29** — Undercover : la manche continue avec les mêmes mots et rôles jusqu'à une
  vraie victoire ; la réponse de Mr. White est annoncée à tous (demandé le
  2026-12-23, étape 21).
- **E30** — Une famille en or : règle de l'émission, ou « chacun son tour » en option
  (demandé le 2026-12-23, étape 22).
- **E31** — Spyfall : par défaut, un innocent accusé est éliminé et la manche
  continue avec le même lieu et les mêmes rôles, jusqu'à ce que l'imposteur soit
  démasqué ou reste seul avec un innocent ; « une seule accusation » reste au
  choix de l'hôte (validé par Kévin le 2026-12-23, étape 13).
- **E19** — Éventuel, non planifié : Spyfall, « decks » alternatifs, vus par
  Kévin sur spyfall.co le 10 décembre. Deck « Animaux » (« trouver le chasseur
  parmi les animaux ») : sans doute un animal secret partagé par les joueurs,
  un chasseur à démasquer à la place de l'espion. Deck « Pays » (« trouver le
  dictateur avant qu'il ne trouve votre pays ») : un pays secret, un dictateur à
  la place de l'espion. Lecture faite à partir des seuls libellés, règles non
  vérifiées. Mise en œuvre envisagée : l'hôte choisit le deck dans le lobby ;
  chaque deck a ses cartes, ses rôles (8 au moins par carte) et le nom de
  l'intrus.

## Définition de « terminé »

- [ ] Les 10 jeux sont opérationnels (E4 à E13).
- [ ] À la soirée du 31 décembre, au moins 4 jeux ont été joués sans que Kévin
  ait à dépanner.

## Décisions de démarrage

| Question | Réponse | Statut |
|---|---|---|
| Q1 Périmètre | 10 jeux, pour le 31 décembre 2026 | décidé |
| Q2 Transport | `github`, dépôt à créer | décidé |
| Q3 Stack | Celle du hub : React, NestJS, Socket.IO, SQLite | décidé |
| Q4 Hébergement | NAS en Docker, joint par le Wi-Fi de la maison et, à distance, par Tailscale Funnel (port 10000, derrière un portail) ; le PC (`launch.bat`) en secours | décidé |
| Q5 Accès | Invités avec code de partie et pseudo | décidé |
| Q6 Secrets | Un seul : la clé du lien d'accès à distance, dans `.env` sur le NAS, jamais versionnée | décidé |
| Q7 Configuration | Variables d'environnement (`CORS_ORIGINS`, `VITE_API_URL` existent) | décidé |
| Q8 Socle du dépôt | Privé | décidé |
| Q9 Données et sauvegarde | Parties jetables ; questions et cartes versionnées | décidé |
| Q10 Langue | Français seulement | décidé |
| Q11 Usage | Le 31 au soir, les invités ouvrent la page sur leur téléphone et enchaînent les jeux | décidé |
| Q12 Modèle de menace | Protéger le NAS ; à distance, n'admettre que les porteurs du lien. Pas de protection contre un invité qui triche, porteur du lien compris | décidé |

## Données personnelles

Pseudo et avatar, le temps d'une partie.

## Exceptions aux règles

| Règle | Exception | Raison |
|---|---|---|
| R1 | Du code existe avant ce besoin | Reprise d'un hub existant |
| R4 | L'étape 1 est la revue des jeux, le déploiement vient à l'étape 2 | Demande de Kévin, l'appli tourne déjà en local |
| R6 | Habillage actuel gardé jusqu'au 31 décembre | Délai |
| R11 | Pas de compte pour les invités ; à distance, un lien secret commun, sans mot de passe | Seuls un pseudo et un avatar sont stockés |
| R11 | `http` au lieu de `https` (confirmé par Kévin le 2026-12-08) | Port local seulement : sur le Wi-Fi de la maison. L'accès par Internet passe en `https` (Funnel) et par le portail |

## Couverture de la grille (R14)

| Catégorie | Statut |
|---|---|
| G1 Périmètre | clair |
| G2 Données | clair, parties jetables |
| G3 Parcours | clair pour les jeux existants, partiel pour les cinq nouveaux : précisé au début de leur étape |
| G4 Qualités | clair, secours sur le PC si le NAS tombe |
| G5 Intégrations | sans objet |
| G6 Cas limites | clair : coupure, rechargement, départ, hôte (E3, E17) |
| G7 Contraintes | clair |
| G8 Vocabulaire | clair ; « hôte » inclut le maître de jeu de Faux-Culte |
| G9 Signaux de fin | clair |
| G10 Restes | barème de Tout Pile, provisoire (tolérance tranchée le 2026-12-10) |

## Clarifications

### 2026-12-23
- Jeu à distance par Tailscale demandé par Kévin (E20). Q4 (« sans Funnel »),
  Q6, Q12 et les exceptions R11 restent valables jusqu'à l'étape 12, qui les
  révise.
- Accès par Funnel, réservé aux personnes à qui Kévin envoie un lien secret. Ni
  mot de passe à taper, ni compte par joueur.
- Étape 12 : Q4, Q6, Q12 et les exceptions R11 révisées (voir
  `docs/decisions/0004-acces-distant-funnel-portail.md`).

### 2026-12-10
- Tout Pile, tolérance : chaque question est « exacte » (années, petits
  nombres) ou « à 5 % près », affiché avec la question pour les deux équipes.
  Remplace la tolérance fixée question par question et le réglage de partie
  (choix de Kévin, sur proposition de Claude). Le barème de points reste
  provisoire.
- Spyfall : un lieu n'est pas re-tiré tant que tous n'ont pas été joués dans la
  partie ; 29 lieux ajoutés d'après une liste donnée par Kévin (54 au total).
- Decks alternatifs de Spyfall notés pour plus tard (E19).

### 2026-12-09
- Faux-Culte passe en standby, à la demande de Kévin (E6, voir « Après le 31
  décembre »). Il reste dans la définition de « terminé », comme un jeu
  reporté après la soirée.
- Partage du lien de la partie : boutons « Copier le lien », WhatsApp et SMS,
  à côté du bouton « Copier » du code. Demandé pendant l'essai sur le NAS.
- Le passage en `https` est noté comme idée non planifiée, après le 31 (E18).
  On reste en `http` d'ici là, sur recommandation de Claude.

### 2026-12-08
- Boutons « Fin de la partie » (hôte) et « Quitter la partie » (tous), avec
  passage de l'hôte au joueur suivant (E17). Demandés pendant l'essai
  d'Undercover, étendus par Claude à Spyfall et Faux-Culte.
- Undercover se joue à l'oral : la saisie des indices est retirée (E4). Le jeu à
  distance viendra peut-être plus tard (E16).
- Ne pas révéler le rôle d'un éliminé sera un mode alternatif (E15), placé
  après le 31 avec le mode « rôle caché ».

### 2026-12-07
- Undercover garde le rôle visible. Un mode « rôle caché » est prévu pour plus
  tard (E14), hors définition de « terminé ».
- Définition de « terminé » donnée par Kévin.
- La soirée a lieu chez Kévin, avec 8 joueurs au maximum.
- Plan validé par Kévin. Besoin validé ensuite, avec les choix proposés
  par Claude (accès, hébergement, habillage, formats de jeu, hors périmètre).
- Tous les jeux candidats sont retenus, sauf Traître à bord.
- Ordre voulu par Kévin : revue des jeux déjà développés (fonctionnels ou non,
  reste à faire), puis développement et intégration des autres.
