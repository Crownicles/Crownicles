# Équilibre des events par profil de joueur

Un profil de joueur ne doit pas « prendre cher » trop souvent, ni gagner trop souvent ou trop rarement. L'outil `scripts/balance.mjs` mesure, pour une vingtaine de profils types tirés de la production, quelle part des issues qu'ils peuvent obtenir leur coûte vraiment et quelle part les récompense, event par event, carte par carte et sur tout le jeu. Les gains passent par les mêmes contrôles que les pertes.

**Ce qui compte, c'est le global.** Tant que tous les events ne sont pas réécrits, un event peut être déséquilibré : les bornes portent sur l'ensemble du jeu (chaque profil, chaque carte), et les repères par event ne servent qu'à situer un event. Les events relus sont immuables : leurs chiffres guident les prochains events et les réécritures, sans qu'on y retouche.

**Un risque élevé est permis s'il est compensé.** Une carte, un event ou un choix peut faire prendre cher souvent, à condition que ce qu'on y gagne compense ce qu'on y perd : c'est la valeur moyenne qui doit rester équilibrée, pas la fréquence des pertes. Seuls les choix prudents restent prudents dans tous les cas.

## Utilisation

Depuis la racine du dépôt :

- `node .github/skills/write-event-texts/scripts/balance.mjs` : écrit le rapport complet dans `.event-rewrites/balance/report.md` (bornes globales, profils, pistes d'action, cartes, repères par event) et affiche le résumé.
- `node .github/skills/write-event-texts/scripts/balance.mjs <id>...` : détail d'events, profil par profil et choix par choix (part d'issues coûteuses, et entre parenthèses le nombre d'issues possibles).
- `validate.mjs <id>` affiche en fin de rapport une section `BALANCE` : comment la réécriture déplace les chiffres globaux (`population 16 % -> 17 %`), les bornes qu'elle fait franchir ou qu'elle rétablit, et les repères de l'event. C'est une information, jamais une erreur.

## Les profils

Mesurés le 29/11/2026 sur les **140 joueurs réguliers** (au moins 3 jours de jeu sur les 14 derniers), avec leurs vraies statistiques (équipement, objet et potion compris, calculés par le code du jeu), leur familier disponible, leurs matériaux, leurs badges et leur argent.

**12 profils réels** : les joueurs sont répartis en 4 tranches de niveau, puis en 3 niveaux de force dans chaque tranche, d'après la moyenne de leurs percentiles en attaque, défense et vitesse. Chaque profil est le joueur médian de sa case, et pèse la part des joueurs de la case.

| Profil | Tranche | Niveau | Attaque | Défense | Vitesse | PV max | Familier | Poids |
|---|---|---:|---:|---:|---:|---:|---|---:|
| `débutant-faible` | 1-40 | 7 | 46 | 21 | 10 | 72 | non | 6 % |
| `débutant-moyen` | 1-40 | 26 | 70 | 74 | 19 | 101 | oui | 5 % |
| `débutant-fort` | 1-40 | 27 | 252 | 107 | 4 | 137 | non | 6 % |
| `intermédiaire-faible` | 41-80 | 58 | 120 | 86 | 88 | 138 | oui | 7 % |
| `intermédiaire-moyen` | 41-80 | 55 | 159 | 268 | 116 | 155 | oui | 6 % |
| `intermédiaire-fort` | 41-80 | 64 | 390 | 163 | 71 | 174 | oui | 7 % |
| `confirmé-faible` | 81-110 | 88 | 484 | 325 | 57 | 208 | oui | 9 % |
| `confirmé-moyen` | 81-110 | 104 | 511 | 354 | 185 | 224 | oui | 8 % |
| `confirmé-fort` | 81-110 | 97 | 464 | 669 | 263 | 217 | non | 9 % |
| `vétéran-faible` | 111+ | 124 | 610 | 422 | 443 | 244 | oui | 13 % |
| `vétéran-moyen` | 111+ | 121 | 495 | 641 | 493 | 241 | oui | 12 % |
| `vétéran-fort` | 111+ | 132 | 670 | 510 | 570 | 252 | non | 13 % |

**8 variantes** du joueur courant (`confirmé-moyen`), qui ne pèsent rien dans les moyennes mais ne doivent pas être punies : `sans-familier`, `fatigue` (25 % d'énergie), `karma-bas` (-60), `karma-haut` (90), `fauche` (300 pièces), `riche` (300 000 pièces), `chef` (cuisine 95), `sans-materiaux`. Le karma n'est pas encore en production : tous les profils réels sont à 0.

## Le score d'une issue

Chaque issue reçoit un score en points ; 1 point vaut environ 1 % de la vie maximale du joueur.

| Ce que fait l'issue | Points |
|---|---|
| vie | 1 par % de la vie maximale du profil (-25 PV : -35 pour `débutant-faible`, -10 pour `vétéran-fort`) |
| temps bloqué | -1 par 20 minutes : `lostTime` pour `occupied` (et `sleeping` quand il est donné), sinon la durée de l'altération (`hurt` 300 min = -15, `lost` 270 min = -13,5, `sleeping` 180 min = -9) |
| gain de temps (`timeGain`) | +1 par 20 minutes gagnées |
| pièces | 1 par 25 pièces |
| objet (`randomItem`) ou familier (`givePet`, `randomPet`) | +10 |
| gemme, jeton | +5, +1 |
| expérience | 1 par 40 |
| matériau donné ou consommé | ±2 par unité |
| nourriture donnée à la guilde | par ration : friandise +0,4, salade ou viande +5, soupe ultime +12 |
| énergie | 1 par 50 |
| amour du familier | ±1 par point, avec un familier seulement |
| points de score (`bonusPoints`) | 1 par 1 000 |
| `oneshot` | -100 |
| combat | -3 d'énergie, plus l'espérance des issues `won` et `lost`, avec une chance de victoire de 1 / (1 + e^(-(niveau du joueur - niveau du monstre + 10) / 15)) |

Depuis la refonte des altérations, une affection (`hurt`, `sick`, `lost`…) ne bloque plus le joueur : sa durée compte ici comme une estimation du handicap, avec le même poids qu'avant. Ce poids reste à recaler sur les données de production.

Une issue est **coûteuse** (le joueur « prend cher ») à **-10 ou moins** : 10 % de la vie, 3 h 20 bloqué ou 250 pièces. Elle est **gratifiante** à +5 ou plus. Une sieste de 3 heures (-9) n'est pas coûteuse ; se perdre 4 h 30 ou se blesser, si. Le karma ne compte pas : ce n'est pas une perte immédiate.

## Le joueur qui optimise

Un joueur qui connaît toutes les issues compare les choix. `scripts/choices.mjs [ids]` fait ce calcul pour tous les profils, plus le joueur courant avec un familier de chaque tag, et signale les choix **évidents** (les meilleurs pour 80 % des profils ou plus, avec 3 points d'avance) et les **pièges** (jamais à moins de 2 points du meilleur, pour personne).

- **Chaque choix a son joueur** : une condition (vitesse, attaque, familier, matériau, argent, karma) en fait le meilleur pour quelqu'un. Le texte montre cette condition : *vous n'êtes pas assez vif* apprend au joueur quoi changer pour la prochaine fois.
- **Un piège reste permis** quand il est méchant, absurde ou annoncé par l'intro. Il coûte alors du karma ou fait rire.
- **Un vrai repas soigne comme un repas** (+20 à +40) : le joueur blessé a une raison de choisir la table, celui en pleine forme non.
- **Le hasard seul ne met pas en prison** : une grosse perte dépend du profil, ou se devine dans le choix.
- Le score ignore ce dont le joueur a besoin sur le moment (vie, argent, temps) : un petit écart entre deux choix est un bon signe.

## Les pondérations

Elles suivent le tirage du jeu.

- **Issues** : tirées uniformément parmi celles que le profil peut obtenir, avec les règles de `OutcomeRequirements.ts` (vie au maximum, lit toujours disponible, missions de campagne et `canAcceptPet` ignorés). Une possibilité masquée par sa `condition.level` est retirée.
- **Choix** : pondérés par la part des joueurs qui les font en production sur 30 jours ; un choix jamais joué prend la part moyenne. `end` (pas de réponse) compte avec sa part réelle.
- **Events d'une carte** : tirés uniformément parmi ceux de la carte (déclencheur `mapId` ou `mapAttributes`), comme `getRandomEvent`. Les events saisonniers (déclencheur `date`) sont écartés.
- **Cartes** : pondérées par le nombre d'arrivées en production sur 30 jours. Une carte qui n'a qu'un event est un lieu d'histoire (l'île, le château) : elle n'est pas comparée aux autres.

## Les bornes du jeu

| Borne | Valeur | Ce qu'elle garantit |
|---|---|---|
| `profileMax` | 25 % | aucun profil ne prend cher plus d'une fois sur 4 |
| `profileMin` | 8 % | aucun profil réel ne prend cher moins d'une fois sur 12 : sans risque, les choix ne comptent plus |
| `profileGap` | 10 points | les meilleurs profils peuvent prendre cher un peu moins souvent, pas beaucoup moins |
| `inversion` | 2 points | un profil meilleur (tranche et force au moins égales) ne prend jamais cher nettement plus souvent qu'un plus faible |
| `rewarding` | | chaque profil réel gagne au moins aussi souvent qu'il prend cher |
| `variantGap` | 5 points | une variante (sans familier, fatiguée, au karma bas…) ne prend pas cher beaucoup plus souvent que son profil de base, et ne gagne pas beaucoup moins souvent |
| `zoneValue` | 5 points | sur chaque carte, la valeur moyenne d'un event pour un profil reste à moins de 5 points de sa moyenne sur tout le jeu. En dessous, c'est une **zone noire** : les gains ne compensent pas les pertes. Au-dessus, c'est une **zone dorée** : les gains écrasent le risque. |
| `whiteZone` | 5 % | aucune carte n'est sans risque pour un profil réel |
| `rewardMax` | 40 % | aucun profil ne gagne plus de 2 fois sur 5 : au-delà, une récompense n'en est plus une |
| `rewardMin` | 12 % | aucun profil réel ne gagne moins d'une fois sur 8 |
| `rewardGap` | 10 points | entre le profil réel qui gagne le plus souvent et celui qui gagne le moins souvent |
| `rewardInversion` | 5 points | un profil meilleur ne gagne jamais nettement moins souvent qu'un plus faible. La marge est plus large que pour les pertes, car un soin pèse plus lourd sur une petite réserve de vie, si bien que les débutants gagnent un peu plus souvent. |
| `barrenZone` | 5 % | aucune carte n'est stérile : chaque profil réel y gagne au moins une fois sur 20 |

Une carte où un profil prend cher plus de 45 % du temps (`highRisk`) est une **zone à haut risque**. Le rapport la liste, mais ce n'est pas une borne franchie tant que sa valeur reste dans les 5 points : une carte dangereuse et généreuse est bienvenue.

## Les repères par event

Ils situent un event ; il peut les franchir tant que le jeu reste dans les bornes.

- Un choix ne coûte pas plus de 2 fois sur 3, sauf si ses gains le compensent (valeur à moins de 5 points de la moyenne du profil) ou si c'est un choix risqué par nature : voler, pousser, tuer, tricher, corrompre, écraser, entrer par effraction.
- Un choix prudent (passer, refuser, rebrousser chemin, attendre, observer…) ne coûte pas plus d'une fois sur 3.
- L'event, pondéré par les choix des joueurs, ne coûte pas plus d'une fois sur 2, sauf si ses gains le compensent. Son choix le plus sûr ne coûte pas plus d'une fois sur 3, même dans un event à haut risque.
- L'écart entre le profil réel le plus exposé et le moins exposé ne dépasse pas 50 points.
- Un profil réel a au moins 2 issues possibles dans chaque choix, sinon il relit toujours le même texte.
- Un choix ne récompense pas plus de 2 fois sur 3, et l'event pas plus d'une fois sur 2, sauf si leur risque équilibre ces gains (valeur à moins de 5 points au-dessus de la moyenne du profil).
- Chaque profil réel peut gagner quelque chose dans au moins un choix.
- L'écart de gains entre le profil réel le plus récompensé et le moins récompensé ne dépasse pas 50 points.

## Résultats au 29/11/2026

- La population prend cher sur 16 % des issues, de 22 % pour `débutant-faible` à 14 % pour `vétéran-fort`. Toutes les bornes de profil sont respectées.
- La moitié de l'écart vient de la vie : les pertes sont en points de vie absolus, donc bien plus lourdes pour un débutant. Avec la même vie maximale pour tous, `débutant-faible` passerait de 22 % à 18 %. L'autre moitié vient des seuils de statistiques qui favorisent les joueurs forts : c'est voulu, tant que l'écart reste faible.
- Les events qui pèsent le plus sur les débutants, hors events relus : 70, 23, 48, 71, 63 et 29.
- La population gagne sur 22 % des issues, et les gains sont plats : de 20 % pour `confirmé-faible` à 24 % pour `débutant-faible`. Toutes les bornes de gains sont respectées, et aucune carte n'est stérile. Les débutants gagnent un peu plus souvent parce qu'un soin compte davantage pour eux.
- Les events non relus qui retiennent le plus les gains des profils confirmés : 22, 51, 45, 5 et 70.
- Dans 21 events, au moins un profil réel ne peut rien gagner dans aucun choix. Une dizaine d'events ont un choix trop généreux pour certains profils, souvent un repos qui soigne beaucoup un débutant (event 13, l'auberge).
- Zone noire nette : le Bois Hurlant (events 11 et 23). Les débutants et les intermédiaires y prennent cher 36 à 39 % du temps et n'y gagnent que 10 % du temps, soit 7 à 12 points de moins que leur moyenne. L'event 11 étant relu, c'est l'event 23 qui peut ajouter un gain ou une porte de sortie.
- Zones noires pour le seul `débutant-faible` (et parfois `débutant-moyen`), à 6 ou 7 points de sa moyenne : le Chemin du Dédale (31, 42, 85), le Mont Célestrum (8, 21, 51) et la Cour du Château (82, 83, 89).
- Zones dorées pour les débutants : la Voie champêtre (5, 33) et L'Étendue (14, 62).
- Zones blanches : Le Berceau (events 9 et 22) pour les joueurs à partir du niveau 41, la Route des Merveilles (3, 4 et 73) pour presque tous, et la Forêt Du Vieillard, le Grand Axe et L'Étendue pour certains vétérans. Un nouvel event ou une réécriture sur ces cartes peut y ajouter un risque.
- Pas encore de zone à haut risque. La Dune (29, 70) en serait l'exemple : les débutants y prennent cher 38 % du temps mais y gagnent 32 % du temps, pour une valeur dans leur moyenne.

## Rafraîchir les données

Les données sont dans `references/balance-data.json`, construit à partir de trois extractions de la production enregistrées dans `.event-rewrites/balance/` (ignoré par git). Chaque fichier est le tableau Markdown renvoyé par le lecteur SQL (`sql-reader`) ; quand la sortie est trop longue, il l'enregistre dans un fichier temporaire, à copier tel quel.

**`players.md`**, base `game` : les joueurs réguliers.

```sql
SELECT p.level AS lv, p.class AS cl, p.money AS mo, p.cookingLevel AS ck, p.fightPointsLost AS fpl,
 (SELECT CONCAT(s.itemId, ':', COALESCE(s.itemLevel, 0), ':', COALESCE(s.itemEnchantmentId, '')) FROM inventory_slots s WHERE s.playerId = p.id AND s.slot = 0 AND s.itemCategory = 0) AS w,
 (SELECT CONCAT(s.itemId, ':', COALESCE(s.itemLevel, 0), ':', COALESCE(s.itemEnchantmentId, '')) FROM inventory_slots s WHERE s.playerId = p.id AND s.slot = 0 AND s.itemCategory = 1) AS a,
 (SELECT s.itemId FROM inventory_slots s WHERE s.playerId = p.id AND s.slot = 0 AND s.itemCategory = 2) AS po,
 (SELECT s.itemId FROM inventory_slots s WHERE s.playerId = p.id AND s.slot = 0 AND s.itemCategory = 3) AS ob,
 pe.typeId AS pet,
 EXISTS (SELECT 1 FROM pet_expeditions x WHERE x.playerId = p.id AND x.status = 'in_progress') AS away,
 (SELECT GROUP_CONCAT(CONCAT(m.materialId, ':', m.quantity) ORDER BY m.materialId) FROM material m WHERE m.playerId = p.id AND m.quantity > 0) AS mat,
 (SELECT GROUP_CONCAT(b.badge ORDER BY b.badge) FROM player_badges b WHERE b.playerId = p.id) AS bd
FROM players p
LEFT JOIN pet_entities pe ON pe.id = p.petId
WHERE p.keycloakId IN (
 SELECT lp.keycloakId FROM draftbot_logs.players lp
 JOIN draftbot_logs.players_possibilities pp ON pp.playerId = lp.id
 WHERE pp.date > UNIX_TIMESTAMP() - 14 * 86400
 GROUP BY lp.id HAVING COUNT(DISTINCT FLOOR(pp.date / 86400)) >= 3)
ORDER BY p.level, p.id
```

**`choices.md`**, base `logs` : les choix faits sur 30 jours.

```sql
SELECT p.bigEventId AS event, COALESCE(p.possibilityName, 'end') AS choice, COUNT(*) AS n
FROM players_possibilities pp JOIN possibilities p ON p.id = pp.possibilityId
WHERE pp.date > UNIX_TIMESTAMP() - 30 * 86400
GROUP BY p.bigEventId, COALESCE(p.possibilityName, 'end')
ORDER BY p.bigEventId, choice
```

**`maps.md`**, base `logs` : les arrivées sur chaque carte sur 30 jours.

```sql
SELECT ml.end AS map, COUNT(*) AS arrivals
FROM players_travels pt JOIN map_links ml ON ml.id = pt.mapLinkId
WHERE pt.date > UNIX_TIMESTAMP() - 30 * 86400
GROUP BY ml.end ORDER BY arrivals DESC
```

Puis, avec le Core compilé (`cd Core && pnpm tsc` : le script lit les classes de `Core/dist` pour calculer les statistiques) :

```bash
node .github/skills/write-event-texts/scripts/build-balance-data.mjs
node .github/skills/write-event-texts/scripts/balance.mjs
```

Mets à jour le tableau des profils et les résultats de ce fichier.

## Effet sur la rétention

Les bornes ci-dessus sont des garde-fous, pas un optimum : elles n'ont pas été calées sur la rétention. Pour savoir si l'issue d'un big event fait arrêter le jeu, on mesure, pour chaque event joué, la part des cas où le joueur ne joue plus aucun big event dans les 14 jours suivants, selon ce que l'issue lui a fait.

**Mesure du 29/11/2026**, sur les big events joués entre 150 et 30 jours plus tôt, choix faits par le joueur seulement :

| Issue | 30 premiers events d'un joueur | Au-delà |
|---|---:|---:|
| quelque chose de mauvais (perte de vie, d'argent, de temps, mort) | 5 à 10 % | 0,5 à 0,9 % |
| quelque chose de bon (vie, argent, objet) | 7 à 11 % | 0,6 % |
| rien | 4 à 8 % | 0,7 % |

- **Aucune nature d'issue ne fait arrêter plus qu'une autre.** Les issues négatives sont même un peu en dessous des positives, sans que l'écart soit sûr. Aux niveaux actuels (16 % d'issues coûteuses, 22 % de gratifiantes), l'équilibre des events n'est pas un levier de rétention mesurable : il reste de la marge pour plus de risque, à condition qu'il soit compensé.
- **Ce qui pèse vraiment, c'est l'arrivée dans le jeu.** Sur les 384 joueurs arrivés en 5 mois, 127 seulement ont atteint leur 8e big event, et 83 jouaient encore 14 jours après le premier. Leurs tout premiers events sont presque toujours le 61 (Portes du château, trois issues vides), puis le 60 (Salle de réception).
- Un joueur régulier ne joue que 2,4 big events par jour de jeu (un trajet dure 2 h en médiane) : chaque event compte, d'où l'importance qu'il soit lisible et varié plus que généreux.

Trois biais faussent la mesure si on ne les écarte pas :
- `end` : un joueur qui ne répond plus est déjà en train de partir ;
- les retours après plus de 14 jours d'absence, qui repartent souvent ;
- le tutoriel (events 60 et 61) et les variations inconnues (première ligne de vie ou d'argent d'un joueur).

La requête, base `logs`, à relancer quand les events réécrits auront tourné un mois en production :

```sql
WITH ev AS (
 SELECT pp.playerId, pp.date, p.possibilityName, p.bigEventId,
  LEAD(pp.date) OVER (PARTITION BY pp.playerId ORDER BY pp.date) AS next_date,
  LAG(pp.date) OVER (PARTITION BY pp.playerId ORDER BY pp.date) AS prev_date,
  ROW_NUMBER() OVER (PARTITION BY pp.playerId ORDER BY pp.date) AS rn
 FROM players_possibilities pp JOIN possibilities p ON p.id = pp.possibilityId
), h AS (
 SELECT playerId, date, value, reason, value - LAG(value) OVER (PARTITION BY playerId ORDER BY date) AS delta
 FROM players_health WHERE date > UNIX_TIMESTAMP() - 200 * 86400
), hb AS (
 SELECT playerId, date, MIN(value) AS value, MIN(delta) AS delta, SUM(delta IS NULL) AS unknown FROM h WHERE reason = 5 GROUP BY playerId, date
), m AS (
 SELECT playerId, date, reason, value - LAG(value) OVER (PARTITION BY playerId ORDER BY date) AS delta
 FROM players_money WHERE date > UNIX_TIMESTAMP() - 200 * 86400
), mb AS (
 SELECT playerId, date, SUM(delta) AS delta, SUM(delta IS NULL) AS unknown FROM m WHERE reason = 5 GROUP BY playerId, date
), it AS (
 SELECT playerId, date FROM items_gains_weapon UNION SELECT playerId, date FROM items_gains_armor
 UNION SELECT playerId, date FROM items_gains_potion UNION SELECT playerId, date FROM items_gains_object
), al AS (
 SELECT s.playerId, s.date FROM players_standard_alterations s JOIN alterations a ON a.id = s.alterationId
 WHERE s.reason = 5 AND a.alteration NOT IN ('none', 'dead')
 UNION SELECT playerId, date FROM players_occupied_alterations WHERE reason = 5 AND duration > 0
), cl AS (
 SELECT ev.*, hb.value AS hv, hb.delta AS hd, mb.delta AS md, COALESCE(hb.unknown, 0) + COALESCE(mb.unknown, 0) AS unknown,
  EXISTS (SELECT 1 FROM it WHERE it.playerId = ev.playerId AND it.date = ev.date) AS item,
  EXISTS (SELECT 1 FROM al WHERE al.playerId = ev.playerId AND al.date = ev.date) AS alt
 FROM ev LEFT JOIN hb ON hb.playerId = ev.playerId AND hb.date = ev.date
 LEFT JOIN mb ON mb.playerId = ev.playerId AND mb.date = ev.date
 WHERE ev.date BETWEEN UNIX_TIMESTAMP() - 150 * 86400 AND UNIX_TIMESTAMP() - 30 * 86400 AND ev.possibilityName IS NOT NULL
  AND (ev.prev_date IS NULL OR ev.prev_date > ev.date - 14 * 86400) AND ev.bigEventId NOT IN (60, 61)
)
SELECT IF(rn <= 30, 'events 1-30', 'events 31+') AS stage,
 CASE WHEN unknown > 0 THEN '0 unknown' WHEN hv = 0 OR hd < 0 OR md < 0 OR alt THEN '1 something bad'
  WHEN hd > 0 OR md > 0 OR item THEN '2 something good' ELSE '3 nothing' END AS outcome,
 COUNT(*) AS events, COUNT(DISTINCT playerId) AS players,
 ROUND(100 * AVG(next_date IS NULL OR next_date > date + 14 * 86400), 1) AS stops_pct
FROM cl GROUP BY stage, outcome ORDER BY stage, outcome
```

C'est une corrélation, pas une preuve : certains effectifs sont petits (une quarantaine de morts chez les novices), et les events mesurés sont ceux de `develop`, pas encore les versions réécrites.

## Limites

- Le score est un modèle : ses poids (`SCORE`, `COSTLY`) sont en tête de `balance.mjs` et peuvent se discuter. La chance de victoire d'un combat n'est qu'une estimation sur l'écart de niveau.
- Les listes des choix prudents et des choix risqués sont faites à la main d'après les noms des possibilités (`PRUDENT_CHOICES`, `RISKY_CHOICE`) : ajoute un nom quand un nouvel event en invente un.
- La vie est supposée pleine, et le lit toujours disponible.
