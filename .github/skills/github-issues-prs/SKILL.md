---
name: github-issues-prs
description: Créer une issue ou une pull request Crownicles avec le bon type (Bug, Feature, Task), les bons labels, la milestone et l'assignation, en une seule commande. À utiliser dès qu'on ouvre une issue ou une PR sur Crownicles/Crownicles, ou pour « crée une issue », « ouvre une PR », « mets les bons labels », « mets le bon type ».
---

# Issues et pull requests Crownicles

Une issue est complète quand elle a **un type, des labels et une milestone**, plus un assigné si on la traite tout de suite. Une PR reprend les labels et la milestone de son issue, est assignée et liée à son issue (section 5). Tout se crée en une seule commande : ne jamais laisser l'un de ces champs à poser plus tard.

- Repo : `Crownicles/Crownicles`. Les PR ciblent `develop`, jamais `master`.
- Titres et descriptions en français.
- Le repo est public : ne jamais citer le pseudo, l'identifiant Discord ou l'id d'un joueur. Écrire « signalé par un joueur sur Discord ».
- Ne jamais poster de review ni de commentaire de review sur GitHub (voir la checklist de review).

## 1. Le type de l'issue

Les types sont définis au niveau de l'organisation. `gh issue create` ne sait pas les poser : passer par l'API REST (section 4).

| Type | Quand |
| --- | --- |
| `Bug` | Comportement inattendu, régression, plantage, données incohérentes, information calculée mais jamais affichée |
| `Feature` | Nouvelle fonctionnalité ou évolution visible par les joueurs, y compris un rééquilibrage demandé |
| `Task` | Travail sans changement de comportement attendu : refactoring, CI, tests, dépendances, outillage, traductions |

Vérifier la liste à jour : `gh api graphql -f query='{ repository(owner:"Crownicles", name:"Crownicles") { issueTypes(first:20) { nodes { name description } } } }'`.

## 2. Les labels

Poser **un label de nature** et **tous les labels de zone** qui s'appliquent. Les zones se déduisent des fichiers touchés, ou qui le seront.

### Nature

| Label | Quand |
| --- | --- |
| `bug` | Le type est `Bug` |
| `enhancement` | Nouvelle fonctionnalité ou amélioration. Ajouter la taille : `small feature` (peu de code, faisable par un collaborateur qui code peu) ou `big feature` (gros chantier) |
| `balancing` | Équilibrage de combats, classes, events, économie. Peut accompagner `bug` ou `enhancement` |
| `refactoring` | Aucun changement visible, code amélioré |
| `typo / visu` | Faute de texte ou petit défaut d'affichage |
| `translations` | Mise à jour de traductions (`Lang/`) |
| `obsolete content` | Suppression ou mise à jour de contenu obsolète |
| `test` | Ajout ou outillage de tests |

### Zone

| Fichiers ou sujet | Label |
| --- | --- |
| `Core/` | `core` |
| `Discord/` | `discord` |
| Le fonctionnement d'une commande slash change (`Core/src/commands/`, `Discord/src/commands/`) | `command` |
| Nouvelle migration, nouveau modèle ou nouvelle colonne | `database` |
| Big events et small events (`Core/resources/events/`, `Core/resources/smallEvents/`, `Core/src/core/smallEvents/`) | `event / mini event` |
| Objets, familiers, monstres (`Core/resources/{weapons,armors,objects,potions,pets,monsters}/`) | `items / new pet / new monster` |
| `App/` | `app` |
| `.github/` (workflows, scripts, skills, instructions) | `github` |
| Métriques, logs, Grafana | `monitoring` |
| CGU, politique de confidentialité | `legal` |
| Déploiement, Docker | `deployement` (orthographe du label) |
| Aucun impact pour les joueurs (CI, tests, outillage) | `not end user` |

### Labels à ne pas poser soi-même

- Triage uniquement : `duplicate`, `wontfix`, `not a bug / invalid`, `cannot reproduce`, `help wanted`.
- Réservés à Dependabot : `dependencies`, `javascript`.

### Labels de CI, sur une PR uniquement

- `skip-patch-coverage` : changement testable uniquement par les tests d'intégration (course sur un verrou, migration). À justifier dans la description de la PR.
- `no-translation-sync` : correction française seule (faute, formulation) qui ne change pas le sens, donc sans mise à jour des autres langues.

Liste à jour des labels : `gh label list --limit 200 --json name,description`.

## 3. La milestone et l'assigné

- Une issue qui a déjà une milestone la garde, et la PR la reprend.
- Sinon, prendre la prochaine milestone de version ouverte, c'est-à-dire le plus petit numéro `X.Y.Z` encore ouvert :
  ```bash
  gh api 'repos/Crownicles/Crownicles/milestones?state=open&per_page=100' --jq '.[] | "\(.number) \(.title)"'
  ```
  Les milestones thématiques (`App`, `le karma`, `Après les villes`…) ne servent que si le sujet en relève. `X.X.X` est le backlog non planifié.
- L'API attend le **numéro** de la milestone, `gh pr create` attend son **titre**.
- Assigner le compte connecté (`gh api user --jq .login`) quand il traite le sujet tout de suite, par exemple une issue ouverte juste avant sa PR. Une issue ouverte pour plus tard reste sans assigné.

## 4. Créer l'issue en une commande

Titre au format `Domaine : problème ou comportement`, par exemple `Campagne : la mission « Atteindre le maximum de jetons » validée par le reset quotidien bloque la campagne à 1/1`. Pas de préfixe `[BUG]:`, réservé au formulaire des joueurs.

Écrire le corps dans un fichier (le markdown est conservé), puis :

```bash
gh api repos/Crownicles/Crownicles/issues \
  -f title="Domaine : description" \
  -F body=@/tmp/issue.md \
  -f type=Bug \
  -f 'labels[]=bug' -f 'labels[]=core' \
  -F milestone=153 \
  -f "assignees[]=$(gh api user --jq .login)" \
  --jq '"#\(.number) \(.html_url) type=\(.type.name) labels=\(.labels | map(.name) | join(",")) milestone=\(.milestone.title)"'
```

- `-F` (et non `-f`) pour `milestone` et `body=@fichier` : il envoie un nombre et lit le fichier.
- Un label contenant des espaces se passe tel quel : `-f 'labels[]=event / mini event'`.
- Poser ou corriger le type d'une issue existante : `gh api -X PATCH repos/Crownicles/Crownicles/issues/<n> -f type=Bug`.

### Corps d'une issue

- **Bug** : `## Description` (ce que le joueur voit), `## Cause` (fichiers et fonctions en cause, si elle est connue), `## Reproduction` (étapes numérotées), `## Comportement attendu`, `## Impact` (nombre de joueurs concernés, mesuré avec le MCP `sql-reader` quand il est disponible).
- **Feature** : `## Contexte`, `## Proposition`, `## Critères d'acceptation`.
- **Task** : `## Objectif`, `## Périmètre`, `## Critères de fin`.

## 5. Créer la PR

1. Branche créée depuis `origin/develop` à jour : `fix/<issue>-<slug>`, `feat/<issue>-<slug>`, `refactor/<issue>-<slug>`, `test/<issue>-<slug>` ou `chore/<slug>`.
2. Titre au format conventionnel, avec le domaine et le numéro de l'issue : `fix(missions): description #5201`. Domaines courants : `missions`, `fights`, `i18n`, `quests`, `notifications`, `discord`, `ci`.
3. Corps : `Fixes #<issue>` en première ligne, puis `## Problème`, `## Cause`, `## Correctif`, `## Tests`.
4. Mêmes labels que l'issue, plus les zones que la PR touche en plus (par exemple `github` si elle ajoute un skill), et mêmes milestone et assigné :

```bash
gh pr create --repo Crownicles/Crownicles --base develop --head <branche> \
  --title "fix(missions): description #<issue>" \
  --body-file /tmp/pr.md \
  --label bug --label core \
  --milestone "6.3.0" \
  --assignee @me
```

Une PR n'a pas de type.

### Lier l'issue à la PR

La branche par défaut du repo est `master` : sur une PR vers `develop`, GitHub ignore `Fixes #<issue>` (l'issue est seulement mentionnée, `willCloseTarget: false`). Le lien se fait à la main, dans la section **Development** de la barre latérale de la PR, en choisissant l'issue. Ni `gh` ni l'API GraphQL ne savent le faire : si on ne peut pas utiliser l'interface web, demander à l'utilisateur de le faire et le signaler dans le compte rendu.

## 6. Vérifier

```bash
gh api repos/Crownicles/Crownicles/issues/<issue> --jq '{type: .type.name, labels: [.labels[].name], milestone: .milestone.title, assignees: [.assignees[].login]}'
gh pr view <pr> --repo Crownicles/Crownicles --json baseRefName,labels,milestone,assignees,closingIssuesReferences
```

La PR doit cibler `develop` et porter la milestone et les labels. `closingIssuesReferences` ne liste l'issue qu'une fois le lien fait dans la section Development.
