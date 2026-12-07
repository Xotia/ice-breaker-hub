# Ajouter des questions — Tout Pile

Toutes les questions du jeu vivent dans [`questions.json`](./questions.json), un simple tableau
JSON. Pas de code à toucher : ouvrez le fichier, ajoutez un bloc, sauvegardez.

## Format d'une question

Deux façons d'écrire le texte d'une question : `text` littéral, ou `type` + `sujet` (généré
automatiquement). Voir les deux sections suivantes.

```json
{
  "id": "q13",
  "text": "Combien de bougies sur le plus grand gâteau d'anniversaire jamais réalisé ?",
  "answer": 60000,
  "tolerance": 1000,
  "category": "records",
  "source": "https://fr.wikipedia.org/wiki/..."
}
```

| Champ        | Obligatoire | Description |
|--------------|-------------|--------------|
| `id`         | ✅ | Identifiant unique du fichier (ex : `q13`, `q14`, ...). Doit juste être différent des autres — sert en interne pour la pioche et le signalement. |
| `text`       | ⚠️ voir plus bas | La question posée à voix haute, littérale. Formulez-la pour qu'elle appelle **une seule réponse numérique**. Requis si `type`+`sujet` ne sont pas fournis. |
| `type` / `sujet` | ⚠️ voir plus bas | Alternative à `text` : génère la question automatiquement. Voir "Génération rapide" ci-dessous. |
| `answer`     | ✅ | La vraie réponse (un nombre, sans espaces ni unité — `551695`, pas `"551 695 km²"`). |
| `tolerance`  | ❌ | Marge acceptée pour compter comme "pile" (voir ci-dessous). Absent = tolérance par défaut réglée en début de partie (souvent `0` = exact). |
| `category`   | ❌ | Simple étiquette libre (`"histoire"`, `"sciences"`, ...). Non utilisée par le jeu pour l'instant, juste pour vous y retrouver. |
| `source`     | ❌ (mais recommandé) | URL (en général une page Wikipédia FR) pointant vers une source vérifiable de la réponse. Affichée comme lien "🔗 Source" au moment de la révélation, pour que les joueurs puissent vérifier. **À remplir systématiquement pour toute nouvelle question** — c'est ce qui garde la banque de questions fiable. |

## `text` littéral

C'est le mode historique : vous écrivez la phrase complète vous-même. `text` prend priorité sur
`type`+`sujet` s'ils sont présents en même temps, mais dans la pratique n'utilisez qu'un seul des
deux. Utilisez `text` pour tout ce qui ne se formule pas naturellement avec un des 6 gabarits
ci-dessous (c'est le cas de toutes les questions q1 à q12 actuelles, laissées telles quelles).

## Génération rapide avec `type` + `sujet`

Pour aller plus vite, remplacez `text` par un couple `type` + `sujet` : le texte de la question est
alors généré automatiquement au chargement, par simple concaténation :
`lead-in du type + " " + sujet + " ?"`.

| `type`     | Lead-in généré                | Exemple de `sujet` |
|------------|--------------------------------|---------------------|
| `Taille`   | "Quelle est la taille"        | `"de la Dune du Pilat, en mètres"` |
| `Poids`    | "Quel est le poids"           | `"d'un iPhone 15, en grammes"` |
| `Montant`  | "Quel est"                    | `"le prix d'adjudication du tableau le plus cher jamais vendu aux enchères, en dollars"` |
| `Année`    | "Quelle est l'année"          | `"de début de construction du château de Versailles sous Louis XIV"` |
| `Distance` | "Quelle est la distance"      | `"moyenne entre la Terre et le Soleil, en kilomètres"` |
| `Temps`    | "Quel est le temps"           | `"que met la lumière du Soleil pour atteindre la Terre, en minutes"` |

**Règle critique : le `sujet` doit être écrit comme la suite grammaticale exacte de la phrase, avec
l'article/préposition/élision qu'il faut (`"de la ..."`, `"d'un ..."`, `"du ..."`, `"de l'..."`,
selon ce qui se lit correctement).** L'app ne fait **aucune** correction grammaticale automatique
— elle concatène bêtement `lead-in + " " + sujet + " ?"`. C'est un choix délibéré : accorder du
français automatiquement (élisions, genre, nombre...) n'est pas fiable à automatiser, donc c'est à
vous, l'auteur, de l'écrire directement dans `sujet`.

Exemples réels (repris de `questions.json`), avec le texte généré résultant :

```json
{ "id": "q13", "type": "Taille", "sujet": "de la Dune du Pilat, en mètres", "answer": 110, "tolerance": 15, "category": "geographie", "source": "https://fr.wikipedia.org/wiki/Dune_du_Pilat" }
```
→ *"Quelle est la taille de la Dune du Pilat, en mètres ?"*

```json
{ "id": "q14", "type": "Poids", "sujet": "d'un iPhone 15, en grammes", "answer": 171, "tolerance": 10, "category": "technologie", "source": "https://fr.wikipedia.org/wiki/IPhone_15" }
```
→ *"Quel est le poids d'un iPhone 15, en grammes ?"*

```json
{ "id": "q15", "type": "Montant", "sujet": "le prix d'adjudication du tableau le plus cher jamais vendu aux enchères, en dollars", "answer": 450300000, "tolerance": 5000000, "category": "art", "source": "https://fr.wikipedia.org/wiki/Salvator_Mundi_(L%C3%A9onard_de_Vinci)" }
```
→ *"Quel est le prix d'adjudication du tableau le plus cher jamais vendu aux enchères, en dollars ?"*

```json
{ "id": "q16", "type": "Année", "sujet": "de début de construction du château de Versailles sous Louis XIV", "answer": 1661, "tolerance": 5, "category": "histoire", "source": "https://fr.wikipedia.org/wiki/Ch%C3%A2teau_de_Versailles" }
```
→ *"Quelle est l'année de début de construction du château de Versailles sous Louis XIV ?"*

Note : l'idée initiale d'une question "record d'alcoolémie" a volontairement été remplacée par la
question q15 sur le record d'adjudication d'un tableau aux enchères. Les "records" d'alcoolémie qui
circulent en ligne sont très souvent invérifiables ou relèvent de la légende urbaine médicale — et
tout l'intérêt du champ `source` est justement de garder des faits vérifiables. Si vous tenez à
cette question précise, ajoutez-la vous-même une fois que vous avez une source médicale fiable et
citable pour l'appuyer.

## Régler la tolérance

- Réponse précise et facile à connaître exactement (année, nombre de dents...) → `tolerance: 0` ou absent.
- Réponse approximative par nature ou grand nombre (population, distance, superficie...) → donnez
  une marge proportionnelle à l'ordre de grandeur, par exemple :

| Ordre de grandeur de la réponse | Tolérance indicative |
|---|---|
| Dizaines/centaines (ex : 206) | 0 à 5 |
| Milliers (ex : 384 400) | ~10 000 |
| Centaines de milliers (ex : 551 695) | ~5 000 à 50 000 |
| Millions (ex : 68 000 000) | ~500 000 |
| Dizaines de millions (ex : 37 000 000) | ~2 000 000 |

C'est une valeur absolue (`±tolerance`), pas un pourcentage : `answer: 15650000, tolerance: 100000`
veut dire que tout ce qui tombe entre 15 550 000 et 15 750 000 compte comme "pile".

## Ajouter plusieurs questions d'un coup

Ajoutez simplement de nouveaux blocs séparés par des virgules dans le tableau :

```json
[
  { "id": "q1", "text": "...", "answer": 1665, "tolerance": 20, "category": "monuments", "source": "https://fr.wikipedia.org/wiki/..." },
  { "id": "q2", "text": "...", "answer": 2145000, "tolerance": 50000, "category": "geographie", "source": "https://fr.wikipedia.org/wiki/..." },

  { "id": "q19", "text": "Ma nouvelle question ?", "answer": 42, "tolerance": 1, "category": "divers", "source": "https://fr.wikipedia.org/wiki/..." },
  { "id": "q20", "type": "Distance", "sujet": "d'une autre chose, en kilomètres", "answer": 100, "category": "divers", "source": "https://fr.wikipedia.org/wiki/..." }
]
```

⚠️ Pièges JSON classiques à éviter :
- Pas de virgule après le **dernier** élément d'une liste (`}` final sans `,` derrière).
- Toujours des guillemets doubles `"..."`, jamais simples.
- Les nombres s'écrivent sans espaces ni séparateurs de milliers (`68000000`, pas `68 000 000`).

Après modification, l'app recharge automatiquement la banque (`npm run dev` en watch) — aucune
recompilation manuelle nécessaire.

## Questions signalées par les joueurs

Quand une question est signalée en jeu (bouton 🚩), elle atterrit dans le tableau de bord
`/tout-pile/flags`, pas directement dans ce fichier. Allez-y de temps en temps, relisez les
signalements (avec la note laissée par les joueurs), corrigez ou retirez la question fautive dans
`questions.json`, puis videz l'entrée dans le dashboard une fois traitée.
