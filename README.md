# ESUR

RUSE à l'envers. Jeu de conquête de territoires, asynchrone, à ordres secrets et résolution simultanée, pour 2 à 5 amis. Mobile d'abord, jouable sur PC.

## Jouer

- **Trois collines** (par défaut) : tenir les trois collines en fin de tour donne la victoire. Chaque colline tenue en fin de tour donne un coffre. Leur propriétaire est toujours visible.
- **Conquête** : le dernier en jeu gagne.
- Les règles de base sont celles de war.app : attaque 0,6, défense 0,7, sans hasard, toutes les armées d’un territoire peuvent partir (option « garde » pour en laisser une), 5 armées par tour plus le bonus de chaque zone tenue en entier.

## Lancer

```sh
npm install
npm run dev        # construit le client et lance le serveur local
npm test           # règles, brouillard, cartes
npm run typecheck
```

## Mettre en ligne (offre gratuite de Cloudflare)

Jeu en ligne : https://esur.darky-ben.workers.dev

Chaque push sur `main` est vérifié (types, tests, build) puis publié par GitHub Actions (`.github/workflows/deploy.yml`). Le dépôt doit avoir les secrets `CLOUDFLARE_API_TOKEN` (modèle « Edit Cloudflare Workers ») et `CLOUDFLARE_ACCOUNT_ID` ; sans le jeton, la publication est sautée avec un avertissement.

À la main :

```sh
npx wrangler login
npm run deploy
```

Un Worker, ses fichiers statiques et deux classes de Durable Objects SQLite. Les clés de notification sont créées au premier usage.

## Organisation

| Dossier | Rôle |
|---|---|
| `src/engine` | Règles pures et reproductibles, carte, types. `viewFor` est la seule information envoyée à un joueur. |
| `src/ai` | IA. Elle ne reçoit que la vue d'un joueur, jamais l'état complet. |
| `src/client` | Interface : carte SVG, planification, résolution animée. |
| `src/worker` | `Hub` (joueurs, sessions, notifications) et `Game` (une partie). |
| `tools` | Construction de la carte, entraînement, mesures d'équilibre. |

## Équilibrer

```sh
npm run train -- 60 collines    # auto-jeu : 60 générations
npm run balance -- 4000         # mesures, écrites dans docs/equilibrage.json
node tools/run.mjs tools/autotune.ts 100 7   # égalise les départs à 4 joueurs
node tools/run.mjs tools/starts.ts 900 3     # compare des départs à 3 joueurs
```

Les règles se changent dans `DEFAULTS` et `FACTIONS` (`src/engine/engine.ts`), la carte dans `src/engine/maps/bretagne.ts`.

Contours des communes : IGN et INSEE, Licence Ouverte, via [france-geojson](https://github.com/gregoiredavid/france-geojson).
