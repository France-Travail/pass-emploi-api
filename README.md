# Mini API Pass Emploi

Version de l'API Pass Emploi réduite à un petit périmètre, avec la même
architecture (Clean Architecture et CQRS, en NestJS) et la même infrastructure
réelle :

- **PostgreSQL** via Sequelize, avec des migrations ;
- **authentification OIDC** : les JWT émis par pass-emploi-connect sont vérifiés
  avec les clés publiques de l'émetteur (JWKS) ;
- **Firebase Cloud Messaging** pour les notifications push ;
- **worker séparé** : jobs Bull sur Redis, comme le mode `IS_WORKER` de l'API.

Le périmètre fonctionnel est le suivant :

- `Conseiller`, `Jeune` (suivi par un conseiller) et `Action` (démarche du jeune,
  avec une date d'échéance) ;
- CRUD des actions, accessible au jeune et à son conseiller ;
- chaque jour à 8h, un rappel push au jeune pour chacune de ses actions encore
  ouvertes dont l'échéance tombe le lendemain (J-1).

## Lancer

```bash
nvm use && yarn install
cp .env.template .env   # renseigner OIDC_ISSUER_URL et FIREBASE_SECRET_KEY
yarn db                 # Postgres et Redis en Docker, puis migrations
yarn db:seed            # facultatif : jeu de données de démo
yarn start              # process web, http://localhost:5000
yarn start:worker       # process worker
```

Pour voir les rappels partir sans attendre 8h :
`CRON_RAPPELS_ACTIONS="*/10 * * * * *" yarn start:worker`.

Les identifiants du jeu de démo doivent correspondre au claim `userId` des tokens
émis par l'OIDC configuré. Ils se surchargent avec `ID_CONSEILLER_DEMO` et
`ID_JEUNE_DEMO`.

| Commande         | Rôle                                                             |
|------------------|------------------------------------------------------------------|
| `yarn test`      | tests unitaires, sans infrastructure                             |
| `yarn test:db`   | tests sur un vrai Postgres et un vrai Redis (Docker), API de bout en bout |
| `yarn typecheck` | vérification des types                                           |

Les ports Docker (55442, 6389, 56442, 6799) sont décalés par rapport à
pass-emploi-api, ce qui permet de faire tourner les deux en même temps.

## Routes

Toutes les routes exigent `Authorization: Bearer <access token OIDC>`.
L'utilisateur est lu dans les claims `userId` et `userType` (`JEUNE` ou
`CONSEILLER`).

| Méthode  | Route                                      | Accès                       |
|----------|--------------------------------------------|-----------------------------|
| `GET`    | `/conseillers/:idConseiller/jeunes`        | le conseiller               |
| `GET`    | `/jeunes/:idJeune/actions`                 | le jeune ou son conseiller  |
| `POST`   | `/jeunes/:idJeune/actions`                 | le jeune ou son conseiller  |
| `GET`    | `/actions/:idAction`                       | le jeune ou son conseiller  |
| `PATCH`  | `/actions/:idAction`                       | le jeune ou son conseiller  |
| `DELETE` | `/actions/:idAction`                       | le jeune ou son conseiller  |
| `PUT`    | `/jeunes/:idJeune/configuration-application` | le jeune                  |

- `POST` attend `{ contenu, description?, dateEcheance }` ;
- `PATCH` attend `{ contenu?, description?, statut?, dateEcheance? }` ;
- `PUT …/configuration-application` attend `{ registration_token }`, le token FCM
  de l'appareil. C'est la même route que dans l'API réelle, appelée par l'app
  mobile.

Règles métier :

- un jeune n'accède qu'à ses propres actions, et un conseiller qu'à celles des
  jeunes qu'il suit (sinon `403`) ;
- une action est créée `PAS_COMMENCEE` ; son contenu est obligatoire et son
  échéance ne peut pas être passée ;
- passer une action à `TERMINEE` pose sa `dateFinReelle`, et la rouvrir la retire ;
- une action terminée ne peut pas être supprimée ;
- le rappel ne concerne que les actions `PAS_COMMENCEE` ou `EN_COURS`, et seulement
  les jeunes qui ont un token push. Quand FCM déclare un token invalide, il est
  effacé.

## Architecture

```
src/
├── config/            lecture des variables d'environnement
├── building-blocks/   Result (success/failure), erreurs métier, Handler, DateService
├── domain/            entités et ports : repositories, Notification.Service, Planificateur
├── application/
│   ├── authorizers/   règle d'accès jeune / conseiller
│   ├── commands/      créer, modifier, supprimer une action ; enregistrer le token push
│   ├── queries/       actions d'un jeune, une action, portefeuille du conseiller
│   ├── jobs/          rappel des actions à J-1
│   └── worker.service.ts  planifie le cron et aiguille les jobs de la file
└── infrastructure/
    ├── auth/          guard OIDC et vérification des JWT (jose)
    ├── clients/       Firebase (firebase-admin)
    ├── repositories/  Postgres (Sequelize) et planificateur Redis (Bull)
    ├── routes/        controllers, validation des payloads, Result → HTTP
    └── sequelize/     modèles, migrations, seeders
```

- **Pas d'exception métier** : chaque handler renvoie un `Result`, que le controller
  traduit en code HTTP (`result.handler.ts`).
- **Autorisation obligatoire** : `Handler.execute()` appelle toujours `authorize()`
  avant `handle()`, donc un handler ne peut pas oublier de vérifier les droits.
- **Ports et adapters** : le domaine déclare des interfaces, l'infrastructure les
  implémente, et `app.module.ts` relie les deux.
- **Web et worker** : le même build tourne en process web (`IS_WEB`) ou worker
  (`IS_WORKER`). Le worker inscrit le cron dans Redis, et Bull dépose un job à
  chaque échéance du cron. Si plusieurs workers tournent, chaque job n'est traité
  qu'une fois.
- **Index partiel** `action_a_rappeler_idx` : il porte sur `date_echeance` et ne
  contient que les actions ouvertes. Son `WHERE` reprend exactement le filtre de la
  requête du job.

## Ce qui reste volontairement hors périmètre

- Création des comptes jeune et conseiller : dans l'API réelle, c'est le parcours
  de première connexion via pass-emploi-connect. Ici, ils viennent du seeder.
- Idempotence des rappels : si le job est rejoué le même jour, le rappel repart.
  Il faudrait mémoriser l'envoi, par exemple dans une colonne `date_rappel` sur
  l'action.
- Envoi en lots : le job traite les actions une par une. Avec beaucoup d'actions,
  il faudrait le découper en lots (cf. `JobParLotsHandler` dans l'API).
- Observabilité (APM, logs ECS), rate limiting, Swagger.
