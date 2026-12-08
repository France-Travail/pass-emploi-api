# Mini API Pass Emploi

Version réduite de l'API Pass Emploi : des conseillers, les jeunes qu'ils suivent et
leurs actions. NestJS, PostgreSQL, Redis, Firebase.

Il n'est pas nécessaire de lancer l'application : lire le code et faire tourner les
tests suffit.

## Tests

Prérequis : Node (version dans `.nvmrc`), Yarn, Docker pour `yarn test:db`.

```bash
nvm use && yarn install
yarn test        # tests unitaires
yarn test:db     # tests sur Postgres et Redis (Docker)
yarn typecheck
```

## Lancer l'application (facultatif)

Demande un émetteur OIDC et une clé de compte de service Firebase, non fournis.

```bash
cp .env.template .env
yarn db          # Postgres et Redis en Docker, puis migrations
yarn db:seed     # données de démo
yarn start
yarn start:worker
```
