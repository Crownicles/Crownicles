# Équilibre des events par profil de joueur

Un profil de joueur ne doit pas « prendre cher » trop souvent. L'outil `scripts/balance.mjs` mesure, pour une vingtaine de profils types tirés de la production, quelle part des issues qu'ils peuvent obtenir leur coûte vraiment, event par event, carte par carte et sur tout le jeu.

**Ce qui compte, c'est le global.** Tant que tous les events ne sont pas réécrits, un event peut être déséquilibré : les bornes portent sur l'ensemble du jeu (chaque profil, chaque carte), et les repères par event ne servent qu'à situer un event. Les events relus sont immuables : leurs chiffres guident les prochains events et les réécritures, sans qu'on y retouche.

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
| pièces | 1 par 25 pièces |
| objet (`randomItem`) ou familier (`givePet`, `randomPet`) | +10 |
| gemme, jeton | +5, +1 |
| expérience | 1 par 40 |
| matériau donné ou consommé | ±2 par unité |
| énergie | 1 par 50 |
| amour du familier | ±1 par point, avec un familier seulement |
| points de score (`bonusPoints`) | 1 par 1 000 |
| `oneshot` | -100 |
| combat | -3 d'énergie, plus l'espérance des issues `won` et `lost`, avec une chance de victoire de 1 / (1 + e^(-(niveau du joueur - niveau du monstre + 10) / 15)) |

Une issue est **coûteuse** (le joueur « prend cher ») à **-10 ou moins** : 10 % de la vie, 3 h 20 bloqué ou 250 pièces. Elle est **gratifiante** à +5 ou plus. Une sieste de 3 heures (-9) n'est pas coûteuse ; se perdre 4 h 30 ou se blesser, si. Le karma ne compte pas : ce n'est pas une perte immédiate.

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
| `variantGap` | 5 points | une variante (sans familier, fatiguée, au karma bas…) ne prend pas cher beaucoup plus souvent que son profil de base |
| `blackZone` | 45 % | aucune carte ne fait prendre cher un profil presque une fois sur deux |
| `whiteZone` | 5 % | aucune carte n'est sans risque pour un profil réel |

## Les repères par event

Ils situent un event ; il peut les franchir tant que le jeu reste dans les bornes.

- Un choix ne coûte pas plus de 2 fois sur 3 (sauf les choix risqués par nature : voler, pousser, tuer, tricher, corrompre, écraser, entrer par effraction).
- Un choix prudent (passer, refuser, rebrousser chemin, attendre, observer…) ne coûte pas plus d'une fois sur 3.
- L'event, pondéré par les choix des joueurs, ne coûte pas plus d'une fois sur 2, et son choix le plus sûr pas plus d'une fois sur 3.
- L'écart entre le profil réel le plus exposé et le moins exposé ne dépasse pas 50 points.
- Un profil réel a au moins 2 issues possibles dans chaque choix, sinon il relit toujours le même texte.

## Résultats au 29/11/2026

- La population prend cher sur 16 % des issues, de 22 % pour `débutant-faible` à 14 % pour `vétéran-fort`. Toutes les bornes de profil sont respectées.
- La moitié de l'écart vient de la vie : les pertes sont en points de vie absolus, donc bien plus lourdes pour un débutant. Avec la même vie maximale pour tous, `débutant-faible` passerait de 22 % à 18 %. L'autre moitié vient des seuils de statistiques qui favorisent les joueurs forts : c'est voulu, tant que l'écart reste faible.
- Les events qui pèsent le plus sur les débutants, hors events relus : 70, 23, 48, 71, 63 et 29.
- Zones blanches : Le Berceau (events 9 et 22) pour les joueurs à partir du niveau 41, la Route des Merveilles (3, 4 et 73) pour presque tous, et la Forêt Du Vieillard, le Grand Axe et L'Étendue pour certains vétérans. Un nouvel event ou une réécriture sur ces cartes peut y ajouter un risque.
- Pas de zone noire.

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

## Limites

- Le score est un modèle : ses poids (`SCORE`, `COSTLY`) sont en tête de `balance.mjs` et peuvent se discuter. La chance de victoire d'un combat n'est qu'une estimation sur l'écart de niveau.
- Les listes des choix prudents et des choix risqués sont faites à la main d'après les noms des possibilités (`PRUDENT_CHOICES`, `RISKY_CHOICE`) : ajoute un nom quand un nouvel event en invente un.
- La vie est supposée pleine, et le lit toujours disponible.
