# Pipeline analytics

## Pourquoi cette pipeline ? Pour qui ?

Pour analyser l'usage de l'application, on ne requête **jamais** la base de production
directement : elle est transactionnelle (elle sert l'app mobile et le web conseiller en
temps réel) et on ne veut ni la ralentir, ni exposer ses données vivantes.

On alimente donc une **base Analytics séparée**, puis on construit dessus des tables de vues
agrégées (par semaine / structure / type d'utilisateur / géographie, et par mois calendaire) que
**Metabase** requête pour les dashboards.

La pipeline fonctionne en mode **ELT** (Extract, Load, **puis** Transform) : on charge d'abord
les données brutes dans la base Analytics, et on transforme ensuite en SQL directement dans
cette base cible. Le "pourquoi ELT et pas ETL" (dump complet trop long, dashboards à garder
< 1 min) est détaillé dans [ADR-004](./decisions/ADR-004-pipeline-analytics.md).

## Vue d'ensemble

```
   BASE API (prod, transactionnelle)                BASE ANALYTICS (dédiée)
 ┌──────────────────────────────────┐            ┌──────────────────────────────────┐
 │  Tables métier                   │  ① DUMP    │  Tables métier (copie)           │
 │   jeune, action, rdv, ...        │ ─────────► │                                  │
 │                                  │            │  evenement_engagement            │
 │  evenement_engagement            │  ② COPY    │   ◄── chargement itératif        │
 │   ◄── EvenementService.creer()   │ ─────────► │        (batch, stream COPY)      │
 │       (1 ligne / acte usager)    │            │                                  │
 └──────────────────────────────────┘            │  ③ ENRICHIR : semaine, jour,     │
   SOURCE (DUMP_RESTORE_DB_SOURCE)               │      géographie (agence/dépt/rég)│
                                                  │                                  │
                                                  │  ④ VUES agrégées (chaque lundi)  │
                                                  │   analytics_fonctionnalites      │
                                                  │   analytics_engagement[_national]│
                                                  │                                  │
                                                  │  ④bis VUES mensuelles (le 1er)   │
                                                  │   analytics_utilisateurs_mensuels│
                                                  │   analytics_ae_mensuels          │
                                                  └─────────────────┬────────────────┘
                                                    TARGET (DUMP_RESTORE_DB_TARGET)
                                                                    │
                                                                    ▼
                                                            Metabase (dataviz)
```

> **Frontière de périmètre** : le repo `pass-emploi-api` s'arrête à la base Analytics et ses
> vues. La restitution (dashboards Metabase) et les indicateurs consolidés vivent en aval
> (voir `pass-emploi-analytics`). Chaque job remonte un `SuiviJob` (succès/échec, volumétrie,
> durée) : c'est le premier réflexe quand un chiffre Metabase paraît figé (cf.
> [investigation baisse RDV](./investigations/2026-05-11-baisse-rdv.md)).

## Comment analyser les données

- Les données à requêter sont dans la **base Analytics**, tables `analytics_fonctionnalites`
  et `analytics_engagement` à la semaine, `analytics_utilisateurs_mensuels` et
  `analytics_ae_mensuels` au mois calendaire (détaillées plus bas).
- Un **événement d'engagement (EE)** = une ligne écrite en prod à chaque acte utilisateur
  important, via `EvenementService.creer(...)` (`src/domain/evenement.ts`). C'est la matière
  première de tout le suivi d'usage.
- Les vues sont **agrégées à la semaine**, ou **au mois calendaire** pour les deux tables
  mensuelles : les analyses fines se font à ces mailles.

## Fraîcheur des données

| Donnée | Mise à jour |
| --- | --- |
| Tables métier (dump) | Quotidien, après le cron 02h30 (job 0) |
| `analytics_population_membres`, `analytics_communications`, `analytics_communication_destinataires` | Quotidien, après le dump (job 0bis) — statuts figés à `date_calcul` |
| `evenement_engagement` | Quotidien (jobs 0 → 1) |
| Colonnes enrichies (`semaine`, `jour`, géo) | Quotidien (job 2) |
| Vues `analytics_*` | **Chaque lundi** — agrégats de la **semaine précédente** (job 3) |
| `analytics_utilisateurs_mensuels`, `analytics_ae_mensuels` | **Le 1er de chaque mois** — agrégats du **mois calendaire précédent**, heure de Paris (job 3bis) |

Les dashboards sur les vues agrégées reflètent donc la semaine précédente au plus tôt le lundi
matin ; la semaine en cours n'apparaît qu'au lundi suivant. De même, le mois en cours n'apparaît
dans les tables mensuelles qu'au 1er du mois suivant.

## Composition de la pipeline

Le dispositif analytics repose sur **deux familles de jobs** :

Les handlers portent un bloc JSDoc (étape, liens de chaîne, tables, `@see` vers cette
page). Ce n'est **pas** du runtime : convention documentée dans
[ADR-005](./decisions/ADR-005-analytics-doc-metadata.md).

### Pipeline quotidienne

Ces jobs s'enchaînent automatiquement chaque nuit (voir [Ordonnancement](#ordonnancement)) :

1. [0-dump-for-analytics.job.ts](../src/application/jobs/analytics/0-dump-for-analytics.job.ts) — copie des tables métier prod → analytics
2. [0bis-charger-les-populations.job.ts](../src/application/jobs/analytics/0bis-charger-les-populations.job.ts) — populations et communications résolues par utilisateur pour Metabase, en parallèle du job 1
3. [1-charger-les-evenements.job.ts](../src/application/jobs/analytics/1-charger-les-evenements.job.ts) — chargement des événements d'engagement
4. [2-enrichir-les-evenements.job.ts](../src/application/jobs/analytics/2-enrichir-les-evenements.job.ts) — enrichissement (semaine, jour, géographie)
5. [3-charger-les-vues.job.ts](../src/application/jobs/analytics/3-charger-les-vues.job.ts) — agrégation des vues de la semaine précédente (le lundi)
6. [3bis-charger-les-vues-mensuelles.job.ts](../src/application/jobs/analytics/3bis-charger-les-vues-mensuelles.job.ts) — agrégation du mois calendaire précédent (enfilé chaque nuit, ne calcule que si le mois manque)

### Maintenance — reprise de l'historique vers le modèle Profil (septembre 2026)

Les événements et toutes les vues capturent désormais `structure` (MILO, FRANCE_TRAVAIL,
CONSEIL_DEPARTEMENTAL, INVITE) **et** `dispositif` (CEJ, PACEA, BRSA, AIJ, AVENIR_PRO, ...).
L'ancienne structure à 12 valeurs (`POLE_EMPLOI_BRSA`, `MILO_PACEA`, ...) n'est plus produite.
Les tables métier recopiées par le dump sont converties par la migration Sequelize de l'API.
L'historique de `evenement_engagement`, ses copies annuelles et les vues `analytics_*`, eux,
ne vivent qu'en analytics : ils se reprennent une fois, **en place et sans recalcul**, avec
[scripts/analytics/migrer-historique-vers-profil.sql](../scripts/analytics/migrer-historique-vers-profil.sql),
puis un run du job 2 (`TASK_NAME=ENRICHIR_EVENEMENTS_ANALYTICS`) qui reconstruit
`evenement_engagement_jeune`, et enfin `yarn tasks:initialiser-la-vue-demarches-ia` qui
recalcule la vue démarches IA avec sa règle avant / après généralisation. Ne pas relancer
`initialiser-les-vues` pour cette reprise : l'ancienne structure encodait déjà le dispositif,
la conversion ligne à ligne donne le même résultat qu'un recalcul, et un recalcul de la vue
`migration` utiliserait les feature flips d'aujourd'hui, pas la population pilote de l'époque.

### Maintenance — recalcul des vues

Pour reconstruire les vues agrégées sur l'historique — évolution des actes d'engagement, ajout
d'une nouvelle vue, correction de données — des jobs sont lancés **à la demande** via task
Scalingo :

- [initialiser-les-vues.job.ts](../src/application/jobs/analytics/initialiser-les-vues.job.ts) — tout l'historique
- [initialiser-les-vues-derniere-annee.job.ts](../src/application/jobs/analytics/initialiser-les-vues-derniere-annee.job.ts) — dernière année
- [initialiser-les-vues-mensuelles.job.ts](../src/application/jobs/analytics/initialiser-les-vues-mensuelles.job.ts) — tables mensuelles, de janvier 2025 au mois précédent

## Ordonnancement

- Le premier job de la pipeline (`0-dump-for-analytics`) est lancé via un **cron** dans le worker, **tous les jours à 02h30** (`DUMP_ANALYTICS = '30 2 * * *'`, voir `src/domain/planificateur.ts`).
- A l'issue du job, deux jobs sont créés dans le worker : charger les événements (job 1, qui enchaîne la suite) et charger les populations (job 0bis, indépendant).
- A l'issue du job, un nouveau job est créé dans le worker pour l'étape enrichir les événements.
- Lorsque le jour de la semaine est un **lundi**, un nouveau job est créé dans le worker pour l'étape charger les vues.
- **Chaque nuit**, un nouveau job est aussi créé pour l'étape charger les vues mensuelles (job 3bis). Il ne calcule que si le mois précédent manque dans `analytics_ae_mensuels`, sinon il ne fait rien : en pratique, il travaille la nuit du 1er.

## Reprise en cas d'échec

Quand un chiffre Metabase paraît figé : consulter d'abord les `SuiviJob` (succès/échec,
volumétrie, durée). Si un job a **levé une exception** (ex. job 1), aucun `SuiviJob` n'est
enregistré — regarder les logs / APM. Voir aussi
[investigation baisse RDV](./investigations/2026-05-11-baisse-rdv.md).

Seul le cron démarre le job 0 ; la suite est enfilée via `ajouterJob`. Pas de retry Bull
automatique (`attempts: 1`). Si le job 1 ou 2 échoue **avant** d'enfiler la suite, l'étape
suivante ne part pas.

Note : le job 0 enfile quand même le job 1 même si le dump remonte une erreur (`stderr`) —
vérifier le `SuiviJob` du dump avant de faire confiance à la suite.

| Situation | Comportement | Piste de reprise |
| --- | --- | --- |
| Job 1 échoue (chargement EE) | Job 2 (et jobs 3 le lundi, 3bis) non enfilés | Relancer via `TASK_NAME=CHARGER_EVENEMENTS_ANALYTICS` ; chargement **incrémental**, un run ultérieur rattrape les EE manquants |
| Job 2 échoue un **lundi** | Job 3 non enfilé | Relancer via `TASK_NAME=ENRICHIR_EVENEMENTS_ANALYTICS` ; les lignes restent avec `semaine is null` jusqu'à un enrichissement réussi, puis enfiler / relancer les vues si besoin |
| Job 0bis échoue (populations) | Les trois tables `analytics_population_membres` / `analytics_communications` / `analytics_communication_destinataires` gardent le contenu de la veille (rebuild transactionnel) | Relancer via `yarn tasks:charger-populations` |
| Job 3 manqué / échoué (vues) | Vues `analytics_*` non mises à jour pour la semaine | Relancer via `TASK_NAME=CHARGER_LES_VUES_ANALYTICS` (semaine précédente), ou `yarn tasks:initialiser-les-vues` / variante dernière année pour un recalcul large |
| Job 3bis manqué / échoué (vues mensuelles), y compris parce que le job 1 ou 2 a échoué | Le mois précédent manque dans les tables mensuelles (calcul transactionnel : jamais de mois à moitié chargé) | Rien à faire : la nuit suivante, le job 3bis calcule le mois tant qu'il manque. Sans attendre la nuit : `yarn tasks:charger-vues-mensuelles` |
| Mois déjà chargé à recalculer (correction de données, nouveau code d'événement) | Le job 3bis ne recalcule jamais un mois présent | `yarn tasks:initialiser-les-vues-mensuelles` (recalcule tous les mois) |

Le run quotidien suivant repart du cron (job 0) : utile pour rattraper les EE, mais **ne
recalcule pas** automatiquement une semaine de vues déjà manquée (job 3 = lundi uniquement).
Les tables mensuelles, elles, se rattrapent seules, à condition que le mois manquant soit encore
le mois précédent : un mois toujours absent à la fin du mois suivant demande
`initialiser-les-vues-mensuelles`.

## Que font les jobs ?

### 0-dump-for-analytics.job.ts

Copie de la base prod vers analytics via `pg_dump` / `pg_restore`, en excluant les tables de logs et d'événements d'engagement.

### 0-dump-populations-for-analytics.job.ts

Hors cron. Dump partiel des neuf tables de populations et des deux vues d'appartenance (`DUMP_TABLES` dans
`0_db_dump_restore.sh`), puis enfile le job 0bis. Voir « Rafraîchir avant l'heure » sous
0bis.

### 0bis-charger-les-populations.job.ts

Matérialise, pour Metabase, ce que les fonctionnalités calculent pour **un** utilisateur,
mais de façon **exhaustive** — trois tables, reconstruites à chaque run (`DELETE` + `INSERT`
dans une transaction, `date_calcul` identique sur toutes les lignes) :

| Table | Une ligne par | Colonnes propres | `statut` (figé à `date_calcul`) |
| --- | --- | --- | --- |
| `analytics_population_membres` | (population, conseiller ou jeune) | `email_conseiller_reference`, `type_conseiller_reference` (`ACTUEL` / `INITIAL` si transfert temporaire) | — |
| `analytics_communications` | communication | `destinataire`, `type`, `push`, `type_notification`, `titre`, `contenu`, `cta_label`, `date_debut`, `date_fin`, `statut_envoi`, `envoi_termine_le`, `nb_destinataires`, `nb_a_envoyer`, `nb_en_cours`, `nb_envoyees`, `nb_erreurs`, `nb_tokens_invalides` | comme ci-dessous |
| `analytics_communication_destinataires` | (communication, conseiller ou jeune destinataire) | `destinataire`, `type`, `titre`, `contenu`, `date_debut`, `date_fin`, `statut_envoi` et `date_traitement_envoi` (statut et date de l'envoi au jeune) | `PASSEE` / `EN_COURS` / `PREVUE` — une `NOTIFICATION` (sans `date_fin`) est `PASSEE` dès sa `date_debut` |

Toutes portent l'identité de l'utilisateur (`email`, `nom`, `prenom`), son profil (`structure`,
`dispositif`) et son lieu d'accompagnement (`id_agence` / `agence` : id et nom de la
structure MiLo, sinon de l'agence FT — pour un jeune, la sienne sinon celle de son
conseiller de référence).
`analytics_communications` ne porte pas l'identité : c'est la table des communications elles-mêmes.

**Membres d'un déploiement.** Joindre `deploiement` à `analytics_population_membres` sur
`id_population` ; le déploiement est actif pour eux si `date_activation <= date_calcul`.

**Format d'une communication.** `type = IN_APP` : bandeau. `type = NOTIFICATION` : entrée dans
le centre de notifications, plus un push si `push = true`.

**Destinataires d'une notification jeune : prévisualisation, puis liste figée.**

| `statut_envoi` de la communication | Destinataires listés | `statut_envoi` du destinataire |
| --- | --- | --- |
| vide (bandeau) ou `A_ENVOYER` | **prévisualisation** : la population résolue à `date_calcul`. Pour un push, seuls les jeunes qui ont un `push_notification_token`, comme à l'envoi ; un jeune qui installe l'app entre le calcul et l'envoi sera ciblé sans y figurer | vide |
| `EN_COURS`, `ENVOYEE`, `ANNULEE`, `EN_ERREUR` | la population **figée** au démarrage de l'envoi (`communication_envoi`), même si un jeune a changé de profil ou de conseiller depuis | `A_ENVOYER`, `EN_COURS`, `ENVOYEE`, `ERREUR`, `TOKEN_INVALIDE` |

`communication_envoi` est purgée 30 jours après la fin de l'envoi (`NETTOYER_LES_DONNEES`) :
passé ce délai, la notification n'a plus de destinataires listés, mais
`analytics_communications` garde les compteurs figés à la fin de l'envoi (`nb_envoyees`,
`nb_erreurs`, `nb_tokens_invalides`) et `nb_destinataires` en reste la somme. Pendant l'envoi,
les compteurs sont ceux de `communication_envoi` à `date_calcul` (`nb_a_envoyer` et
`nb_en_cours` : avancement). Les notifications annulées à la reprise de l'historique
(migration `20260922000000-communication-envoi`) n'ont jamais eu de population figée : ni
destinataires, ni compteurs.

**Pourquoi c'est la vérité.** Le job ne réécrit aucune règle métier : appartenance à une
population (vues SQL `appartenance_population_{conseiller|jeune}`), les
destinataires d'une communication viennent du même chemin que l'app mobile et le web
(`Population.Repository → vues`, puis repositories par ids de population). Les
jeunes destinataires d'une notification pas encore envoyée sont calculés
par la même requête que celle qui fige la population au démarrage de
l'envoi. Si une règle change dans un repository, la table suit au déploiement suivant. Le
test du job le vérifie en croisant la table avec ce que ces repositories renvoient
(message d'un conseiller, nombre de jeunes que l'envoi figera).

**Fraîcheur.** Les statuts sont calculés à `date_calcul` (J-1, ~3h du matin) : une
communication qui démarre à 10h reste `PREVUE` jusqu'au run suivant. Toujours afficher
`date_calcul` (ou « prévue le … ») à côté du statut pour que ce décalage soit lisible.
Côté Metabase, **ne jamais recalculer un statut avec `now()`** : filtrer sur la colonne.

**Rafraîchir avant l'heure.** Le job lit les tables **dumpées** ; pour voir l'effet d'une
population, communication ou déploiement modifié dans la journée, il faut d'abord
rafraîchir ces tables. Une `tasks:*` **enfile** le job dans le worker (rien ne s'exécute dans
le terminal) ; suivre l'avancement dans les `SuiviJob`.

| Besoin | Commande | Durée | Ce qui est rafraîchi |
| --- | --- | --- | --- |
| Voir l'effet d'une population / communication / déploiement | `scalingo --app pass-emploi-api-prod run yarn tasks:dump-analytics-populations` | secondes | les 9 tables de populations (`population*`, `communication*`, `deploiement`, `fonctionnalite`) et les vues `appartenance_population_*`, puis 0bis enfilé automatiquement. Conseillers, jeunes, agences restent à J-1 |
| Tout à jour, y compris agences / structures des conseillers | `scalingo --app pass-emploi-api-prod run yarn tasks:dump-analytics` | > 20 min, dashboards incohérents pendant la restauration | toute la base, puis 0bis (et le job 1) enfilés |
| Recalculer sans re-dumper (code du job changé) | `scalingo --app pass-emploi-api-prod run yarn tasks:charger-populations` | secondes | rien : recalcul sur l'existant |

Le dump partiel est possible parce que les tables de populations ne sont référencées que par
d'autres tables de populations (`communication_envoi` → `communication`, d'où sa présence dans la
liste) ; `conseiller` et `jeune`, référencés partout (actions, RDV…), ne
peuvent pas être restaurés seuls avec `pg_restore --clean`.

### 1-charger-les-evenements.job.ts

Chargement incrémental depuis `evenement_engagement_hebdo` (prod) : événements dont
`date_evenement` est postérieure au dernier déjà chargé en analytics.
Technique utilisée : COPY FROM / TO PostgreSQL via un stream Node (batch de 150 000 lignes).

### 2-enrichir-les-evenements.job.ts

Afin de faciliter l'exploratoire et le reporting, le job enrichit les événements **non encore
enrichis** (`semaine is null` — en pratique, ceux chargés par le job 1 et pas encore enrichis).

1. Mise à jour du schéma analytics (`ALTER TABLE ... ADD COLUMN IF NOT EXISTS`)
2. Enrichissement : semaine, jour, agence / département / région

Les champs enrichis sur `evenement_engagement` :

- `semaine` — maille d'analyse principale
- `jour` — notion d'utilisateur actif (vue engagement)
- `agence` / `departement` / `region` — analyses géographiques

#### Ajouter un champ enrichi

Le schéma analytics n'a pas de migration Sequelize dédiée : les évolutions passent par
`2-enrichir-les-evenements.job.ts` (`mettreAJourLeSchema`, `indexerLesColonnes`, puis la
requête d'enrichissement).

1. **`mettreAJourLeSchema`** — `ADD COLUMN IF NOT EXISTS` sur la table concernée
2. **`indexerLesColonnes`** — `create index if not exists` si le champ sera filtré ou joint
3. **Requête d'enrichissement** — cibler les lignes non enrichies (`where semaine is null`,
   ou la colonne équivalente pour le nouveau champ)
4. **Déployer** — au prochain run nocturne, le schéma est appliqué et les nouveaux EE sont enrichis

Pour **backfill sur l'historique** déjà enrichi (`semaine` renseigné), prévoir une requête
dédiée ou un run manuel : le job quotidien ne retraite pas ces lignes.

### 3-charger-les-vues.job.ts

Afin d'avoir des dashboards qui répondent vite, on fait des calculs d'indicateurs agrégés par Semaine/Structure/Type d'utilisateur/Géographie

- mise à jour des schémas des tables pour l'analytics
- chargement des données de la semaine précédente

**_analytics_fonctionnalites_**
Détaille l'utilisation des fonctionnalités aux mailles :

- categorie-action-nom-structure-dispositif-type-utilisateur-semaine
- categorie-action-structure-dispositif-type-utilisateur-semaine
- categorie-structure-dispositif-type-utilisateur-semaine

Pour cette maille les indicateurs suivants sont calculés :

- nombre d'EE
- nombre d'utilisateurs

**_analytics_fonctionnalites_demarches_ia_**
Même chose que **_analytics_fonctionnalites_**, restreint aux bénéficiaires. Avant la
généralisation des démarches IA (`DATE_GENERALISATION_DEMARCHES_IA`, 2026-04-01), seuls les
bêta-testeurs comptent : bénéficiaires des conseillers porteurs du feature flip `DEMARCHES_IA`,
bénéficiaires transférés depuis ces conseillers, et bénéficiaires ayant utilisé une
fonctionnalité IA dans la semaine. Depuis, tous les bénéficiaires sans exception.
Recalcul de cette seule vue sur tout l'historique : `yarn tasks:initialiser-la-vue-demarches-ia`.

**_analytics_fonctionnalites_migration_**
Même chose que **_analytics_fonctionnalites_** (mêmes mailles et indicateurs), filtré sur les
utilisateurs liés à une migration :

- conseillers dont un `feature_flip.feature_tag` contient `migration`
- jeunes présents dans `archive_jeune` avec un `motif` contenant `migration`

(voir `3-1bis-vue-fonctionnalites-migration.ts`).

**_analytics_engagement_**
Détaille l'engagement des utilisateurs aux mailles :

- structure-dispositif-type_utilisateur-semaine-departement-region

Pour cette maille les indicateurs suivants sont calculés :

- nombre d'utilisateurs ayant au moins un événement dans les deux derniers mois
- nombre d'utilisateurs ayant au moins 2 événements dans la semaine (**actif**)
- nombre d'utilisateurs ayant été actifs au moins 3 semaines sur les 6 dernières semaines
- nombre d'utilisateurs ayant été actifs au moins 4 semaines sur les 6 dernières semaines

**_analytics_engagement_national_**
Détaille l'engagement des utilisateurs aux mailles :

- structure-dispositif-type_utilisateur-semaine
  Le retrait des niveaux departement-region permet d'avoir des chiffres exacts à l'échelle nationale.

Les indicateurs sont les mêmes que pour la table analytics_engagement

### 3bis-charger-les-vues-mensuelles.job.ts

Les dashboards au **mois calendaire** (avec choix d'un mois passé) ne peuvent pas agréger
`evenement_engagement` à la volée : la requête dépasse le délai de Metabase. Ce job précalcule
donc chaque mois dans deux tables.

- Enfilé **chaque nuit** par le job 2, il calcule le **mois calendaire précédent** s'il n'est
  pas encore dans `analytics_ae_mensuels`, sinon il ne fait rien. Le calcul a donc lieu la nuit
  du 1er, et une nuit en échec est rattrapée la suivante.
- Seuls ses **échecs** sont notifiés. Un succès se lit dans son `SuiviJob` : `mois`,
  `dejaCharge` et, le jour du calcul, le nombre de lignes écrites.
- Un mois se calcule d'un bloc, dans une transaction : ses lignes sont supprimées puis
  réinsérées dans les deux tables. Un verrou sur les deux tables fait attendre un second calcul
  lancé en même temps (reprise et job de la nuit) ; les lectures Metabase ne sont pas bloquées.
- Ce job et la reprise créent eux-mêmes les deux tables (`migrerLesVuesMensuelles`) : le job 3
  et sa `migrate()` ne les touchent pas.
- Les bornes du mois sont en **heure de Paris** : du 1er à 0h au 1er du mois suivant à 0h. Un
  événement du 31 octobre à 23h30 UTC (0h30 à Paris) compte en novembre. Les jours de
  `nb_jours` sont aussi des jours de Paris.
- Comme pour `analytics_fonctionnalites`, les événements sans structure ou de structure
  `PASS_EMPLOI` sont exclus.

**_analytics_utilisateurs_mensuels_**
Une ligne par mois-id_utilisateur-type_utilisateur-structure-dispositif. Un utilisateur peut
avoir plusieurs lignes dans le mois s'il a changé de structure ou de dispositif : compter les
utilisateurs avec `count(distinct id_utilisateur)`, pas `count(*)`.

- `mois` : 1er jour du mois
- `nb_ae` : nombre d'événements du mois
- `nb_jours` : nombre de jours distincts avec au moins un événement
- `codes` : codes d'événements distincts du mois, triés (filtrer un code avec
  `'ACTION_CREE' = ANY(codes)`)

**_analytics_ae_mensuels_**
Une ligne par mois-structure-dispositif-type_utilisateur-code.

- `nb_ae` : nombre d'événements
- `nb_utilisateurs` : nombre d'utilisateurs distincts. Il ne s'additionne pas d'un code à
  l'autre : un utilisateur compte dans chacun des codes qu'il a déclenchés.

### initialiser-les-vues-mensuelles.job.ts

Recalcule les deux tables mensuelles pour chaque mois complet, de janvier 2025 (premier mois
de `evenement_engagement` ; les années précédentes vivent dans les tables annuelles et sont
ignorées) au mois précédent. Chaque mois remplace ses lignes. À lancer **une fois après le
déploiement** qui crée ces tables, puis après toute correction de données :

```
scalingo --app pass-emploi-api-prod run yarn tasks:initialiser-les-vues-mensuelles
```

La task enfile le job dans le worker : suivre l'avancement dans les logs (une ligne par mois)
puis dans le `SuiviJob` (`premierMois`, `dernierMois`, `nbMois`).

### initialiser-les-vues.job.ts

Si vous avez besoin de recalculer les vues analytics dans le passé (suite à une mise à jour d'actes d'engagement ou de création de nouvelles vues), vous pouvez relancer les calculs via une task Scalingo

```
scalingo --region osc-fr1 --app pass-emploi-api-staging run yarn tasks:initialiser-les-vues
```

[Une variante existe pour relancer uniquement les calculs sur la dernière année.](../src/application/jobs/analytics/initialiser-les-vues-derniere-annee.job.ts)
