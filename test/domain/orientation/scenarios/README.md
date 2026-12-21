# Scénarios d'orientation

Un scénario décrit **un jeune** (ses pastilles, ses goûts, ses revirements), jamais un parcours : le
résultat attendu se juge sur le top 3 final, quelles que soient les cartes proposées.

Exemples à copier : [`ines-sport-stable.feature`](./ines-sport-stable.feature) (profil stable),
[`yanis-bascule-ambulancier.feature`](./yanis-bascule-ambulancier.feature) (revirement).

## Règles d'écriture

- Un fichier `.feature` en français (`# language: fr`), dans ce dossier. Un ou plusieurs scénarios par fichier.
- `Étant donné` / `Et` décrivent le jeune. `Quand` est **toujours** « il fait son exploration jusqu'au résultat ».
  `Alors` / `Et` disent ce qu'on attend, jamais « la carte n° N ».
- Un revirement se déclenche sur ce que le jeune a **vu** (« dès qu'il a vu … »), jamais sur un numéro d'étape.
- Plusieurs fiches dans une phrase = « au moins une de ». Une condition par règle, pas de ET / OU.
- Un verdict sur une fiche l'emporte sur un verdict sur son domaine ; une règle de revirement active l'emporte
  sur un verdict sans condition.
- Une fiche non jugée est refusée par prudence.
- Les intitulés se **recopient** : fiches depuis `test/fixtures/orientation/referentiel-rome-recette-2026-12-21.json`,
  pastilles depuis `centres-interet-connus.json`, domaines depuis `grands-domaines.json` (14 grands domaines,
  pas les 110 domaines fins).

## Phrases disponibles

`« … »` est un intitulé recopié ; `<N>` un nombre ; `:` annonce un tableau à une colonne.

| Étape           | Phrase                                                                           |
|-----------------|----------------------------------------------------------------------------------|
| Le jeune        | `un jeune qui choisit la pastille « … »`                                         |
| Le jeune        | `qui est intéressé par le domaine « … »`                                         |
| Le jeune        | `qui n'est pas intéressé par le domaine « … »`                                   |
| Le jeune        | `qui est intéressé par la fiche « … »`                                           |
| Le jeune        | `qui n'est pas intéressé par la fiche « … »`                                     |
| Revirement      | `qui, dès qu'il a vu « … », devient intéressé par les fiches :`                  |
| Revirement      | `qui reste pas intéressé par les fiches :` (juste après le revirement)           |
| Quand           | `il fait son exploration jusqu'au résultat`                                      |
| Alors           | `son top 3 contient au moins une fiche parmi :`                                  |
| Alors           | `son top 3 ne contient aucune fiche du domaine « … »`                            |
| Alors           | `son top 3 ne contient aucune des fiches où il est resté pas intéressé`          |
| Alors           | `une fiche parmi les suivantes lui est proposée dans les <N> premières cartes :` |
| Alors           | `s'il a vu « … », son top 3 contient au moins une fiche où il est devenu intéressé` |

## Lancer et lire une erreur

```bash
TZ=UTC ENVIRONMENT=test yarn mocha 'test/**/scenarios/*.test.ts'
```

Chaque fichier a un test « ses phrases et ses intitulés sont tous reconnus ». Une erreur cite le fichier et la
ligne, avec une suggestion :

```
jeune.feature:5 — Fiche « Sportif / Sportive professionnel(le) » inconnue. Vouliez-vous dire : « Sportif professionnel / Sportive professionnelle » ?
```

Les scénarios restent `pending` tant que l'algo d'orientation n'existe pas : seule la syntaxe est vérifiée.
