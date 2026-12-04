# Mini API Pass Emploi

Version très réduite de l'API Pass Emploi, avec la même architecture que l'API
réelle : Clean Architecture et CQRS, en NestJS.

- **Domaine** : `Conseiller`, `Jeune` (suivi par un conseiller), `Action` (démarche
  du jeune avec une date d'échéance).
- **CRUD des actions**, accessible au jeune et à son conseiller.
- **Worker** : chaque jour à 8h, une push rappelle au jeune ses actions encore
  ouvertes dont l'échéance tombe le lendemain (J-1).

## Lancer

```bash
nvm use && yarn install
yarn start                                       # http://localhost:3000
CRON_RAPPELS_ACTIONS="*/10 * * * * *" yarn start # rappels toutes les 10 s, pour la démo
yarn test
yarn typecheck
```

Au démarrage, un jeu de données de démo est chargé (`donnees-de-demo.ts`) :

| Id             | Rôle                                                              |
|----------------|-------------------------------------------------------------------|
| `conseiller-1` | suit `jeune-1` et `jeune-2`                                       |
| `conseiller-2` | suit `jeune-3`                                                    |
| `jeune-1`      | 3 actions à échéance demain : 2 ouvertes (rappelées), 1 terminée  |
| `jeune-2`      | 1 action à échéance dans 5 jours (non rappelée)                   |

## Routes

L'authentification est simulée : l'appelant passe les headers
`x-utilisateur-type` (`JEUNE` ou `CONSEILLER`) et `x-utilisateur-id`.

| Méthode  | Route                      | Corps                                                  |
|----------|----------------------------|--------------------------------------------------------|
| `GET`    | `/jeunes/:idJeune/actions` |                                                        |
| `POST`   | `/jeunes/:idJeune/actions` | `{ contenu, description?, dateEcheance }`              |
| `GET`    | `/actions/:idAction`       |                                                        |
| `PATCH`  | `/actions/:idAction`       | `{ contenu?, description?, statut?, dateEcheance? }`   |
| `DELETE` | `/actions/:idAction`       |                                                        |

```bash
curl localhost:3000/jeunes/jeune-1/actions \
  -H 'x-utilisateur-type: CONSEILLER' -H 'x-utilisateur-id: conseiller-1'

curl -X POST localhost:3000/jeunes/jeune-1/actions \
  -H 'content-type: application/json' \
  -H 'x-utilisateur-type: JEUNE' -H 'x-utilisateur-id: jeune-1' \
  -d '{"contenu":"Relancer le recruteur","dateEcheance":"2026-12-20"}'
```

Règles métier :

- un jeune n'accède qu'à ses propres actions, et un conseiller qu'à celles des
  jeunes qu'il suit (sinon `403`) ;
- une action est créée `PAS_COMMENCEE` ; son contenu est obligatoire et son échéance
  ne peut pas être passée ;
- passer une action à `TERMINEE` pose sa `dateFinReelle`, et la rouvrir la retire ;
- une action terminée ne peut pas être supprimée ;
- seules les actions `PAS_COMMENCEE` ou `EN_COURS` font l'objet d'un rappel.

## Architecture

```
src/
├── building-blocks/   Result (success/failure), erreurs métier, Handler, DateService
├── domain/            entités et ports (interfaces Repository, Notification.Service)
├── application/
│   ├── authorizers/   règle d'accès jeune / conseiller
│   ├── commands/      créer, modifier, supprimer une action
│   ├── queries/       lire une action, lister les actions d'un jeune (+ query-models)
│   └── jobs/          rappel des actions à J-1
└── infrastructure/
    ├── auth/          guard d'authentification (simulée)
    ├── repositories/  adapters en mémoire + données de démo
    ├── notifications/ adapter de push (journalise au lieu d'envoyer)
    ├── routes/        controller, validation des payloads, Result → HTTP
    └── worker/        cron qui déclenche le job
```

- **Pas d'exception métier** : chaque handler renvoie un `Result`, que le controller
  traduit en code HTTP (`result.handler.ts`).
- **Autorisation obligatoire** : `Handler.execute()` appelle toujours `authorize()`
  avant `handle()`, donc un handler ne peut pas oublier de vérifier les droits.
- **Ports et adapters** : le domaine déclare des interfaces, l'infrastructure les
  implémente, et `app.module.ts` relie les deux.
- **Horloge injectée** (`DateService`) : les tests fixent la date du jour.

## Simplifications par rapport à l'API réelle

| Mini API                                  | API réelle                                                   |
|-------------------------------------------|--------------------------------------------------------------|
| Repositories en mémoire                   | PostgreSQL et Sequelize, avec migrations                     |
| Headers `x-utilisateur-*`                 | JWT OIDC émis par pass-emploi-connect                        |
| Cron dans le même process que l'API       | Process worker séparé (`IS_WORKER`), jobs Bull sur Redis     |
| Push journalisée                          | Firebase Cloud Messaging                                     |
| Le job ne retient pas les rappels envoyés | À ajouter pour l'idempotence (ex. `dateRappel` sur l'action) |

Le worker doit tourner dans le même process que l'API parce que les données sont en
mémoire. Avec une vraie base, il pourrait devenir un process à part sans toucher au
job handler.
