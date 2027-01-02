# LASTOMBÉ

RUSE à l'envers. Jeu de conquête de territoires, asynchrone, à ordres secrets et résolution simultanée, pour 2 à 5 amis. Mobile d'abord, jouable sur PC.

## Jouer

- **Trois collines** : tenir les trois collines en fin de tour donne la victoire. Chaque colline tenue coûte 2 renforts par tour. Leur propriétaire est toujours visible.
- **Creeps** (option, cumulable avec tous les modes) : environ 8 % des territoires sont des neutres à 4 défenseurs qui gardent un coffre. Leur place est connue de tous dès le départ, même dans le brouillard, et une prise ne s’apprend qu’en voyant la région. Celui qui prend le territoire gagne une carte au hasard : Renfort, Échange, Bombe, Rempart, Longue-vue (voir un territoire plus loin pendant un tour ; absente des parties sans brouillard), Leurre (les autres voient 10 armées de trop sur un territoire pendant 3 tours), Pacte du diable (+10 armées, puis 3 reprises par tour jusqu’à 12), Quitte ou double (renforts du tour doublés ou perdus), Placement (6 renforts contre 10 trois tours plus tard), Assurance (2 renforts, puis 2 rendus par territoire perdu dans le tour), Embuscade (un territoire paraît vide jusqu’à la première attaque), Patate chaude (jouée aussitôt : −2 renforts par tour, passe au joueur à qui on prend un territoire), Bombe à retardement (vue de tous, rase un territoire trois tours plus tard), Chasse au trésor (3 nouveaux coffres), Colons (pari sur un territoire caché : gagné s’il est neutre, sinon aucun renfort ce tour-ci ; seulement avec le brouillard complet) ou Appel aux armes (1 armée dans chaque territoire vide, 8 au plus). Une Embuscade n’est pas plus trahie par les données qu’un Leurre. Un Leurre arrive chez les autres comme un renfort ordinaire : aucune donnée envoyée ne le trahit, sauf un combat, qui se joue avec les vraies armées.
- **Mission secrète** : chaque joueur reçoit quatre territoires éparpillés (`dealMissions`), différents de ceux des autres et connus de lui seul. Les tenir tous en fin de tour donne la victoire ; l'élimination aussi. Au même tour, le plus de territoires l'emporte, puis le plus d'armées. Les missions des autres ne quittent pas le serveur avant la fin de la partie.
- **Conquête** (par défaut) : le dernier en jeu gagne.
- Les règles de base sont celles de war.app : attaque 0,6, défense 0,7, sans hasard, toutes les armées d’un territoire peuvent partir (option « garde » pour en laisser une), 5 armées par tour plus le bonus de chaque zone tenue en entier.
- **Peuples** (option, à l’essai) : au tout début du premier tour, chacun choisit entre trois peuples tirés au hasard. Le tirage est fait une seule fois, par le serveur, et deux joueurs peuvent avoir le même. Le choix reste secret jusqu’à la résolution. Les IA et les absents choisissent dans leur tirage (`botFaction` dans `src/ai/bot.ts`). Pour ajouter un peuple : une ligne dans `FACTIONS`, puis son nom dans `PLAYABLE` quand il est prêt pour les joueurs. La Traque attaque à 1 contre les neutres et les creeps (`wild`), à 0,5 contre les joueurs. Équilibre visé : 20 à 30 % de victoires à quatre contre trois joueurs sans peuple, mesures dans `docs/races.json`. Les pouvoirs qui punissent une prise (Volatils, Maudits) valent bien plus que leur chiffre, parce que l’adversaire n’ose plus attaquer : ils sont compensés par une défense de 0,4. Un pouvoir qui gonfle ou cache un effectif passe par `swollen`, où s’additionnent les cartes Leurre et Embuscade et le mensonge des Illusionnistes.
- **Les Changelins** (`disguise`) : leurs territoires passent pour des neutres jusqu’à leur première attaque contre un joueur ou une colline. L’état garde dans `decoy` ce que les autres croient voir, et `project`, `viewFor` et `emit` sont les seuls endroits qui en tiennent compte. La liste des joueurs montre un autre peuple tiré au hasard. Tout pouvoir qui réagit à un joueur doit traiter un joueur déguisé comme un neutre (`disguised`), sinon il le trahit. Ils ne sont pas proposés en brouillard léger ni sans brouillard.

## Comptes et historique

- Repère « suis-je attendu » (`src/client/attendu.ts`, ordre des parties dans `suivante.ts`) : le sablier à gauche du nom du joueur, et à côté du menu en partie. En or avec le nombre de parties en ligne qui attendent ses ordres (ou son choix de carte de revanche), gris sinon ; le solo ne compte pas. Un clic ouvre la suivante, échéance la plus proche d'abord, et fait le tour. Le compte vient de `/api/waiting`, relu à chaque page, au retour dans l'app et chaque minute.
- Accueil d'un joueur connu (`drawHome` dans `src/client/main.ts`, `src/client/accueil.ts` et `accueil.css`) : à partir de 1000 px, les parties occupent la grande colonne, celles où il doit jouer en premier et en or ; logo, boutons et clans passent à gauche. En dessous de 1000 px, une seule colonne, inchangée. Un visiteur sans partie garde l'accueil centré.
- L'accueil propose « Se connecter » et « Créer un compte » (identifiant et mot de passe). On peut aussi jouer avec un simple pseudo. Le compte (pseudo et mot de passe) est facultatif et garde tout ce qui a été joué en invité. Pas d'e-mail : un code de secours, montré une fois, permet de changer un mot de passe oublié.
- `/classement` : tous les comptes, par victoires puis défaites. Seules comptent les parties en ligne terminées à plusieurs humains ; les comptes nommés « test… » ou « essai… » sont masqués (`isTestName`).
- `/joueur/<pid>` : profil public d'un compte, ouvert depuis le classement (`GET /api/players/<pid>`, `publicProfile` dans `src/worker/hub.ts`) : rang, statistiques, cartes, face à face et dix dernières parties. Seulement les parties en ligne terminées à plusieurs humains ; jamais de partie en cours, de code de partie ni de code de secours.
- `/amis` : demandes par identifiant ou par lien d'ami, joueurs déjà croisés. À la création, on coche les amis à inviter ; ils reçoivent une notification et une invitation sur leur accueil.
- Une partie en ligne n'a pas de nombre de joueurs à choisir : elle commence avec les présents et les IA ajoutées dans le salon, 5 au maximum.
- Blason et couleur préférée (facultatifs) : choisis à la création du compte ou dans `/profil`, enregistrés par `PUT /api/look`. Les règles sont dans `src/engine/look.ts` : le premier arrivé garde sa couleur, l'autre en reçoit une bien distincte ; la couleur est fixée au lancement (`seats[].color`) et un changement de profil ne prend jamais celle d'un autre joueur, mais une IA cède la sienne. Sans choix, le blason vient du nom. Les blasons viennent de `tools/blasons.py` : `n-…` faits pour ben et ses amis, `c-…` classiques, `v-…` planches à thèmes, rangés par thème dans `CREST_THEMES` (les onglets du choix ; seul le thème ouvert charge ses images), tous avec une pastille à la couleur du joueur. Les anciens `t-…` (gris teintés, retirés) sont convertis à la lecture par `currentCrest`. Affichage : `crest()` et `paint()` dans `src/client/crest.ts`.
- `/clans` et `/clan/<id>` : clans (`src/worker/clans.ts`, `src/client/clans.ts`). Un joueur peut en avoir plusieurs. Les admins invitent (amis, identifiant, ou lien secret `/clan/rejoindre/…`), renomment, changent la bannière et nomment d'autres admins ; la page se lit par tout joueur connecté. À la création d'une partie, un bouton coche tout le clan. Le clan BZH est créé d'office pour ben et ses amis (`bzh()`).
- Bannières de clan : `tools/bannieres.py` les découpe dans `public/bannieres` et écrit `src/engine/bannieres.ts`. `bannerOf()` (`src/engine/look.ts`) rend toujours une bannière valide, tirée du nom sans choix ; `banner()` et `bannerPicker()` (`src/client/banner.ts`) l'affichent et la font choisir.
- `/profil` : statistiques (toutes, entre amis, contre l'IA), bilan face à chaque ami, historique, réglages du compte. `/profil/partie/N` : classement, courbe et carte rejouée tour par tour.
- Les résultats sont dans l'annuaire (`Hub`), le film d'une partie en ligne dans son objet `Game`. Les parties solo sont envoyées par l'appareil une fois finies.
- Schéma : `Hub` ajoute ses tables et colonnes au démarrage (`addColumn`), sans rien effacer. Les parties finies avant l'historique y entrent à la première visite du profil.

## Dynamon

[Dynamon](src/worker/dynamon.ts) est un îlot de notifications pour Windows, dans un autre dépôt. Il lit environ chaque minute le nombre de parties en ligne où le joueur doit agir.

```http
GET /api/me/notifications
Authorization: Bearer dyn_esur_…

{"count":1}
```

- Seules comptent les parties en cours qui attendent ses ordres : ni salon, ni invitation, ni partie finie, ni revanche à choisir (le sablier du jeu, lui, compte la revanche). Le cookie est ignoré.
- 401 si le jeton est absent, faux ou révoqué ; 429 avec `Retry-After` au-delà de 30 lectures par minute ; 5xx en cas de panne, jamais un faux zéro.
- Le jeton se crée, se renouvelle et se révoque dans `/profil`, section Intégrations (`GET`, `POST`, `DELETE /api/me/dynamon-token`, compte et cookie de session exigés). Un seul par compte, montré une fois ; la table `dynamon` du `Hub`, créée au démarrage, n'en garde que l'empreinte SHA-256, la date et les 4 derniers caractères. Il ne permet ni de jouer ni de toucher au profil.
- Sur le PC : variable d'environnement `DYNAMON_ESUR_TOKEN`, puis relancer Dynamon.

## Statistiques de clan

`/clan/<id>/stats`, réservée aux membres : scores, rivalités, peuples et cartes, sur les parties en ligne terminées où au moins deux membres jouaient.

- `src/engine/duels.ts` : une partie finie devient un résumé d'environ 1,5 Ko (qui a attaqué qui, et qui il aurait pu attaquer), calculé une seule fois à partir du replay et rangé dans la table `duels` de l'annuaire. Changer un calcul : augmenter `DUELS_VERSION`, les parties sont relues à la visite suivante, vingt par demande.
- Le choix de cible se juge sur la carte du début du tour. Attendu contre un joueur : sa part des régions adverses autour de la région qui attaque. Acharnement : choix observés / attendus.
- Un joueur déguisé n'est pas une cible choisie. Ce que l'IA joue après un abandon, ou pour un absent (clé `auto` de l'objet `Game`, depuis le 2026-12-29), n'est attribué à personne.
- `src/engine/clanstats.ts` : les additions, faites dans le navigateur pour que les filtres soient immédiats. Pas de surnom sous 12 choix et 4 parties (`ENOUGH`), ni quand la fourchette à 90 % contient ×1.
- `src/engine/feats.ts` : le meilleur fait de chaque sorte par partie (plus grande bataille, plus longue paix...), relevé dans la même lecture. Un fait contre un joueur hors du clan ne sort pas du serveur. `src/engine/records.ts` en tire les records, et des anecdotes à partir des totaux, chacune avec son minimum de parties ou d'attaques.
- `src/client/carton.ts` : les images à partager (carnet du clan, record, anecdote, dossier), dessinées dans le navigateur.
- Les parties d'avant le replay (28 décembre 2026) comptent dans les scores, les peuples et les cartes, pas dans les rivalités.

## Abandon

`surrender` (`src/engine/abandon.ts`), appelé par `resign` de l'objet `Game`, tout de suite et non à la fin du tour.

- S'il ne reste qu'un autre joueur en jeu (partie à deux, ou les autres déjà sortis) : la partie s'arrête, il gagne (`winBy: 'abandon'`). Une IA compte comme un joueur.
- Sinon : les régions redeviennent neutres avec leurs armées, 2 à la place de 0. Le joueur garde sa place en spectateur (`quit.watch`) et voit tout, comme un éliminé. Les ordres déjà validés par les autres restent valables.
- S'il ne reste que des IA, elles finissent la partie aussitôt.
- L'événement `abandon` ouvre la résolution suivante, dans le journal et dans le replay (clé `gone` en attendant).
- Avant le 2026-12-30, une IA reprenait la place : ces abandons (`quit` sans `watch`) gardent leur ancien effet.
- En solo, abandonner efface la partie, comme avant.

## Revanche

À la fin d'une partie, le perdant choisit la carte et la revanche démarre aussitôt : mêmes réglages, mêmes joueurs, mêmes IA. Le perdant est le premier joueur éliminé ou parti (`losersFirst` dans `src/engine/results.ts`), sinon le plus petit score. Un joueur qui a abandonné retrouve l'accès à la partie une fois qu'elle est finie. Sans choix au bout de 12 h (`REMATCH_HOURS`), tout le monde peut choisir ; « Je ne rejoue pas » passe la main au perdant suivant et retire la place. Tout est dans `meta.rematch` de l'objet `Game` ; la nouvelle partie est ouverte par `relaunch`.

## Replay et vidéo

À la fin d'une partie, « Revoir la partie » (fenêtre de fin, îlot, page de l'historique) rejoue tout sans brouillard, tour par tour ou action par action, puis en fait une vidéo de 45 s au plus.

- `src/engine/film.ts` : chaque tour résolu est gardé avec ses résultats, jamais ses ordres : une règle changée plus tard ne change pas une partie déjà jouée. `resolveTurn` les donne dans `full`. En ligne, une ligne `rec:N` par tour dans l'objet `Game` ; en solo, `esur:film:<id>` sur l'appareil, pour les cinq dernières parties. « Simuler toute la partie » (partie solo, ou l'adresse `/simulation`) fait jouer les IA d'un bout à l'autre, hors historique et statistiques.
- `MapView.readable` : vrai quand 85 % des effectifs ont leur place sur la carte entière, à la taille réelle de l'écran. Le replay et la résolution d'un tour restent alors en vue globale ; sinon la caméra se rapproche de l'action. Trop petite, la vue d'ensemble du replay n'écrit que les effectifs neutres ou nuls qui ne touchent pas ceux des joueurs.
- Le replay révèle tout : `GET /api/games/:code/replay` ne répond qu'aux joueurs de la partie, et seulement une fois qu'elle est finie.
- `src/client/timeline.ts` : `Story` donne la carte et les compteurs après n'importe quel événement ; `Timeline` place chaque événement dans le temps, en résumé ou en détail. Tout se déduit de l'instant demandé, sans horloge ni transition CSS : lecture, saut en arrière et vidéo donnent la même image.
- `src/client/replay.ts` est le lecteur, `affiche.ts` l'image 16:9, `video.ts` l'encodage (WebCodecs et [Mediabunny](https://mediabunny.dev), chargés seulement à la demande). Rien ne passe par le serveur. MP4 H.264 si le navigateur sait le faire, sinon WebM ; au-delà de 9,9 Mo, l'encodage recommence avec un débit réduit.
- Un nouveau type d'événement s'affiche au replay s'il a une durée dans `detailMs` et un dessin dans `effects`. Sans cela, la carte reste juste mais l'événement passe inaperçu.
- Les parties finies avant le 2026-12-28 n'ont que leur film des territoires, tour par tour. Celles qui étaient en cours commencent au premier tour enregistré.

## Habillage fantastique

`src/client/fantasy.css` habille le thème fantastique (le thème spatial n'est pas touché). Ses images, environ 85 Ko en tout, sont calculées par `python3 tools/habillage.py` (numpy et Pillow) : changer une couleur ou un cadre se fait là, puis on relance le script.

## Banque d'icônes

338 icônes nommées dans `public/icones`, index illustré dans [docs/icones.md](docs/icones.md). `art('longue-vue', 'eclaireur')` en affiche une ; les images des modes, peuples, pouvoirs et cartes se règlent dans `src/client/art.ts`. Pour redécouper les planches : `tools/icones.py`.

## Interface sur petit écran

Sous 1000 px de large, la carte passe d'abord : îlot réduit en haut à gauche, languettes repliées à droite (ordres en haut, à glisser pour changer l'ordre d'exécution ; joueurs et statut en bas) et languette « Menu » en bas (zones, cartes, journal). Pas de boutons de zoom : on pince. Au-delà, rien ne change.

## Lancer

```sh
npm install
npm run dev        # construit le client et lance le serveur local
npm test           # règles, brouillard, cartes, puis parité avec le moteur Rust
npm run parite     # la parité seule, environ 30 secondes
npm run typecheck
```

## Mettre en ligne (offre gratuite de Cloudflare)

Jeu en ligne : https://esur.darky-ben.workers.dev

Le jeu s'appelait ESUR. Ce nom reste dans l'adresse, le Worker, le cookie, les clés du navigateur (`esur:`) et le sel des mots de passe : le changer ferait perdre parties, connexions et comptes. Logo et icône : `tools/logo.py`.

Chaque push sur `main` est vérifié (types, tests, build) puis publié par GitHub Actions (`.github/workflows/deploy.yml`). Le dépôt doit avoir les secrets `CLOUDFLARE_API_TOKEN` (modèle « Edit Cloudflare Workers ») et `CLOUDFLARE_ACCOUNT_ID` ; sans le jeton, la publication est sautée avec un avertissement.

L'app installée se met à jour seule (`src/client/update.ts`) : au retour dans l'app puis chaque minute, elle compare l'heure de construction de la page en ligne à la sienne et se recharge si rien ne serait perdu, sinon elle propose un bouton. Tout nouvel écran qui garde une saisie hors de `localStorage` doit être pris en compte dans `safe()` de `main.ts`.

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
| `sim` | Moteur de simulation en Rust : mêmes règles et même IA, environ 8 fois plus rapide. Voir [docs/moteur-rust.md](docs/moteur-rust.md). |
| `tools` | Construction de la carte, entraînement, mesures d'équilibre. |

## Équilibrer

Les simulations tournent sur le moteur Rust (`sim/`), compilé tout seul au premier lancement ; il faut [Rust](https://rustup.rs). Toute règle changée dans `src/engine` ou `src/ai` doit l'être aussi dans `sim/src`, sinon `npm test` échoue et rien n'est mis en ligne : la marche à suivre est dans [docs/moteur-rust.md](docs/moteur-rust.md).

```sh
npm run train -- 60 collines    # auto-jeu : 60 générations
npm run balance -- 4000         # départs, coffres et peuples : 3 minutes, écrit dans docs/equilibrage.json
npm run balance -- 1000 japon   # une seule carte
```

### L'IA

- `src/ai/bot.ts` : réflexe, un tour à la fois, environ 0,1 ms par décision.
- `src/ai/think.ts` : réflexion. Elle essaie 16 plans, joue deux tours imaginaires avec les vraies règles et garde le meilleur. Elle découvre ainsi seule l'effet d'un pouvoir de peuple.
- `src/ai/memory.ts` : mémoire. Elle suit 12 mondes possibles derrière le brouillard et les corrige à chaque tour avec ce qu'elle voit.
- `src/ai/minds.ts` : ce que le jeu utilise, limité à 250 ms par IA et par tour.

### Tester une race

Les races à l'essai sont décrites dans `tools/races.ts`, jamais dans le jeu. Un joueur l'a, trois non, tous avec la même IA ; résultats dans `docs/races.json`.

```sh
node tools/run.mjs tools/races-test.ts 2000 réflexe nains   # premier tri, 2 secondes
node tools/run.mjs tools/races-test.ts 600 16,1,2 nains     # avec réflexion, moins d'une minute
```

Fiabilité constatée : ±1 renfort par tour se détecte, de même que la garde obligatoire. Le verdict tient pour les pouvoirs passifs qui ne changent pas la façon de jouer. Quand `tools/races-train.ts` améliore nettement une race (cas de la Nuée), son score dépend de la façon de jouer : il faut de vraies parties.

Les règles se changent dans `DEFAULTS` et `FACTIONS` (`src/engine/engine.ts`), les cartes dans `src/engine/maps`.

## Cartes

| Carte | Régions | Zones | Fabrication |
|---|---|---|---|
| Bretagne (`bretagne2`) | 200 | 39 | `python3 tools/cartes/bretagne2.py` |
| France (`france`, Simon's map) | 166 | 37 | `python3 tools/cartes/france.py` |
| Royaume-Uni (`royaume`, Simon's map) | 195 | 41 | `python3 tools/cartes/royaume.py` |
| Australie (`australie`, Simon's map) | 178 | 40 | `python3 tools/cartes/australie.py` |
| Châteaux de la Loire (`loire`, Simon's map) | 148 | 37 | `python3 tools/cartes/loire.py` |
| Japon | 142 | 28 | `python3 tools/cartes/japon.py` |
| Taïwan | 301 | 73 | `python3 tools/cartes/taiwan.py` |
| Tremac | 160 | 33 | `python3 tools/cartes/tremac.py` |
| Les Quatre Gués (`gues`) | 157 | 33 | `python3 tools/cartes/quatre.py` |
| Le Mont-Cloître (`cloitre`) | 153 | 33 | `python3 tools/cartes/quatre.py` |
| Mini World (`miniworld`) | 183 | 37 | `python3 tools/cartes/miniworld.py` |
| Paris au XVIIIᵉ siècle (`paris`, Simon's map) | 182 | 38 | `python3 tools/cartes/paris.py` |
| Kelt’s Trunk (`kelt`) | 119 | 25 | `python3 tools/cartes/kelt.py` |

Le Japon et Taïwan reprennent les régions, liaisons, zones et bonus de deux cartes de war.app (« Japan Shinkansen Bullet Train » et « Formosa Taiwan »), relevés dans `tools/cartes/*.txt`. Les contours sont les nôtres : communes et cantons réels regroupés, puis surfaces rapprochées. Deux régions qui se touchent sans être liées sont séparées par un bras d'eau ; deux régions liées à distance le sont par un trait.
Sur ces cartes, chaque joueur reçoit quatre régions au hasard (`deal` dans `src/engine/engine.ts`), loin des autres. La première Bretagne (`bretagne`, 38 régions) n'est plus proposée mais sert à relire les anciennes parties.
Tremac réunit les lieux-dits autour du hameau de Trémac, à Guipry-Messac, sur 5,5 km de rayon : une région par lieu-dit, découpée le long des vrais chemins, routes et ruisseaux. La Vilaine sépare les deux rives ; on la passe au pont des Deux Rives et à l’écluse de Mâlon.
Les Quatre Gués et Le Mont-Cloître sont imaginaires et pensées pour quatre joueurs : un quart de carte est dessiné, puis tourné trois fois, si bien que les quatre places ont exactement les mêmes voisinages. À quatre chacun part de sa base (`starts`), à deux on part face à face ; à trois ou cinq, les départs sont tirés au hasard comme ailleurs.
Mini World reprend de la même façon la carte « Final Earth » de war.app (relevé dans `tools/cartes/miniworld.txt`, qui dit aussi quelles provinces composent chaque région). La Terre est ronde : cinq liaisons sortent par un bord et reviennent par l'autre (`wrap`), et leurs flèches sont dessinées en deux morceaux.
Kelt’s Trunk est une carte pour rire, en forme de slip : ses deux boules, six régions chacune, rapportent 7 au lieu de 5.

Paris au XVIIIᵉ siècle reprend les vingt quartiers de 1702, les faubourgs et les villages voisins, vers 1789. Les régions suivent les rues d'aujourd'hui sans les grandes percées du XIXᵉ siècle, et le centre est agrandi pour rester jouable. On ne passe la Seine que par les ponts de l'époque, plus le pont Louis XVI, alors en chantier. Les lieux sont dans `tools/cartes/paris_lieux.py`.

L’Australie part de vrais lieux, sans franchir les frontières d’États ; le sud-est, très peuplé, est agrandi exprès. Les récifs, Rottnest, l’île Phillip et les frontières sont tracés à la main dans le script.

Châteaux de la Loire va d'Angers à Gien, sur les vraies communes. Le fleuve sépare les deux rives : on ne le passe qu'à quinze ponts, dessinés par-dessus l'eau (`bridges` dans le fichier de géométrie).

Les outils demandent Python avec `shapely` et `numpy`, et `pyarrow` pour Tremac, Paris et la Loire.

Tremac : © les contributeurs d’[OpenStreetMap](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/), via [Overture Maps](https://overturemaps.org) ; `src/engine/maps/tremac.geo.json` en est dérivé et reste sous ODbL. De même pour Paris et `src/engine/maps/paris.geo.json`, et pour le cours de la Loire dans `src/engine/maps/loire.geo.json`.
Contours des communes : IGN et INSEE, Licence Ouverte, via [france-geojson](https://github.com/gregoiredavid/france-geojson). Japon : Global Map Japan 2016, Geospatial Information Authority of Japan, via [jpn-atlas](https://github.com/biskwikman/jpn-atlas) (BSD). Taïwan : ministère de l'Intérieur, données ouvertes, via [taiwan-atlas](https://github.com/dkaoster/taiwan-atlas) (MIT). Mini World, Australie et Royaume-Uni : [Natural Earth](https://www.naturalearthdata.com), domaine public.

### Simon's map : les cartes à monuments

Ces cartes (liste `SIMON` de `src/engine/engine.ts`) sont rangées à part dans le choix des cartes. Certains territoires y portent un monument réel, `site` dans `src/engine/types.ts`, dont l'effet va à qui tient le territoire :

| Genre | Effet | Défenseurs au départ |
|---|---|---|
| Merveille | `income` : 1 ou 2 renforts par tour | 4 ou 6 |
| Forteresse | `defense` : 0,9 quel que soit l'occupant, neutres compris ; un Rempart ou un peuple qui fait mieux l'emporte | 4 |
| Point de vue | `sight` : voit jusqu'à 3 régions | 3 |

Leur place est connue de tous, même dans le brouillard. Personne ne commence dessus et les creeps n'y vont pas. Chaque monument a un texte court et vrai, montré sur sa fiche (`src/client/monuments.ts`) et la première fois qu'on le prend.

Ajouter une carte : 1) la géométrie dans `tools/cartes/` ; 2) `src/engine/maps/<carte>.ts`, sur le modèle de `france.ts`, avec les dessins faits des traits de `traits.ts` ; 3) une ligne dans `maps/all.ts`, `OFFERED`, `SIMON` et `LOAD` (`src/client/cartes.ts`) ; 4) `node tools/run.mjs tools/silhouettes.ts` ; 5) `npm run balance -- 1000 <carte>`, qui réécrit tout `docs/equilibrage.json` : n'en garder que la carte.
