# Le moteur Rust des simulations

Le jeu (navigateur et serveur) applique les règles de `src/engine/engine.ts`. Les simulations d'équilibrage utilisent une copie en Rust, `sim/`, environ 8 fois plus rapide. `npm run parite` prouve que les deux donnent les mêmes résultats, au bit près. Il fait partie de `npm test`, donc un écart bloque la mise en ligne.

## Ce qui est partagé, ce qui est en double

- **Écrit une seule fois, en TypeScript** : cartes, peuples et leurs chiffres, constantes, poids de l'IA. `tools/moteur.ts` les envoie à Rust à chaque lancement. Changer un chiffre, ajouter une carte ou un peuple fait de pouvoirs existants ne demande donc rien côté Rust.
- **Écrit deux fois** : la logique.

| TypeScript | Rust |
|---|---|
| `src/engine/engine.ts` | `sim/src/engine.rs` |
| `src/ai/bot.ts` | `sim/src/bot.rs` |
| `src/ai/memory.ts` | `sim/src/memory.rs` |
| `src/ai/think.ts`, `play.ts` | `sim/src/think.rs` |
| `src/ai/calc.ts` | `sim/src/calc.rs` |
| `src/engine/types.ts` | `sim/src/data.rs` (réglages, pouvoirs), `sim/src/json.rs` (état, vue) |

Les journaux de résolution (`emit`) n'existent qu'en TypeScript : ils ne changent pas l'état.

## Ajouter une règle ou un pouvoir

1. L'écrire en TypeScript.
2. Nouveau champ de `FactionDef`, `Settings`, `GameState`, `PlayerState` ou `View` : l'ajouter dans `sim/src/data.rs` ou `sim/src/json.rs`.
3. Écrire la même logique dans le fichier Rust correspondant, **avec les mêmes tirages au sort dans le même ordre**.
4. Nouveau pouvoir : lui donner un exemple au hasard dans `POWER` (`tools/parite.ts`). Le banc l'essaiera seul et combiné aux autres.
5. Nouvelle constante exportée par `engine.ts` : la ranger dans `SENT` ou `NOT_SENT` (`tools/moteur.ts`).
6. `npm run parite`.

## Ce que le banc vérifie

- Des situations au hasard (tous les peuples, des peuples inventés, tous les modes, cartes et brouillards, ordres illégaux compris) : distribution, vue de chaque joueur, ordres légaux, résolution.
- L'IA : ordres, mémoire et mondes imaginés, y compris reprise en cours de partie ; puis des parties complètes tour par tour.
- **La couverture** : si une ligne des règles ou de l'IA en TypeScript n'est jamais exécutée pendant les essais, le banc échoue et la montre entre ⟦ ⟧. Il faut alors enrichir `tools/parite.ts` pour atteindre ce cas. Une ligne vraiment inatteignable se note dans `FREE`, avec sa raison.
- Champ ou pouvoir inconnu de Rust : refus immédiat, avec son nom.

De plus, chaque mesure d'équilibre rejoue quelques-unes de ses propres parties en TypeScript (`control` dans `tools/pool.ts`) et s'arrête au moindre écart.

`npm run parite -- 10` fait dix fois plus d'essais.

## Pièges

- `Math.log`, `Math.exp` et `Math.pow` ne donnent pas le même dernier chiffre partout : utiliser `src/ai/calc.ts`.
- `Math.round` et `Math.max` ont des cas particuliers en JavaScript : `jround` et `jmax` dans `calc.rs`.
- Un tri doit comparer deux valeurs calculées séparément (`f(b) - f(a)`), sinon les ex æquo dépendent de l'algorithme de tri.
- Une simulation ne fixe jamais de limite de durée à l'IA (`limit`) : le résultat dépendrait de la machine.
