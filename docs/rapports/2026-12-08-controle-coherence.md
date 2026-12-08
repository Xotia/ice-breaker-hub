# Contrôle de cohérence (R15)

Date : 2026-12-08. Documents : `REGLES.md`, `BESOIN.md`, `PLAN.md`.
Fait par la session qui a ajusté le plan, sans relecteur indépendant.

## Verdict

Aucun écart bloquant : Kévin a confirmé l'exception `http` le 2026-12-08.

## Écarts

| Classe | Écart | Suite |
|---|---|---|
| Bloquant | R11 demande `https`, l'appli sera en `http` sur le Wi-Fi. L'exception existante ne couvrait que l'absence de compte | Exception ajoutée, confirmée par Kévin |
| Important | Étape 3 trop grosse pour une session (R12) | Coupée en 3 et 3 bis |
| Important | E2 citée à l'étape 2, mais l'adresse en dur de Faux-Culte n'y était pas corrigée | Ajoutée à l'étape 2, avec un test |
| Important | Port 3000 du backend déjà réservé sur le NAS | Autre port, à l'étape 2 |
| Important | R8 : aucun audit d'accessibilité | Ajouté à l'étape 10 |
| Mineur | R9 : pas de journal de décisions | Créé à l'étape 2 |
| Mineur | R14 : tableau de couverture absent | Ajouté à `BESOIN.md` |
| Mineur | Barème de Tout Pile provisoire | Gardé tel quel, sauf avis de Kévin |

## Couverture

| Exigence | Rendue vraie par | Preuve |
|---|---|---|
| E1 | étapes 2 et 4, puis chaque nouveau jeu | e2e depuis l'accueil (4), répétition (10) |
| E2 | étape 2 | e2e Faux-Culte, essai de Kévin sur le Wi-Fi |
| E3 | étape 2, 3 bis pour Faux-Culte | e2e coupure de 30 s, rechargement, écran verrouillé 2 minutes |
| E4 | étape 3 | e2e, dont hôte éliminé à 5 joueurs |
| E5, E6, E7 | étape 3 bis | e2e par jeu |
| E8 | étape 4 | e2e jusqu'aux scores |
| E9 à E13 | étapes 5 à 9 | tests de logique et e2e |
| E14, E15 | étape 11, après le 31 | contenu des messages, e2e par mode |
| E16 | aucune, idée non planifiée | sans objet |
| E17 | étapes 3 et 3 bis | e2e de départ et de fin de partie |

Taille : 12 étapes, dont une après le 31, pour E=3 (barème : 6 à 12). Toute
nouvelle étape oblige à revoir l'effort ou le périmètre.
