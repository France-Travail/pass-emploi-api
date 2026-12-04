/* eslint-disable */
import * as Joi from 'joi'
import { parse } from 'pg-connection-string'
import { configurationSchema } from './configuration.schema'

export const TIME_ZONE_EUROPE_PARIS = 'Europe/Paris'
export const TIMEOUT_REQUETE_HTTP_MS = 10000
// Strictement inférieur au timeout HTTP : à égalité, la socket est coupée avant que
// l'erreur SQL ne remonte, et le routeur Scalingo renvoie un 502 HTML au lieu de notre 500 JSON.
export const TIMEOUT_REQUETE_SQL_WEB_MS = TIMEOUT_REQUETE_HTTP_MS - 1000

export function ipClientDepuisForwarded(): boolean {
  return process.env.IP_CLIENT_DEPUIS_FORWARDED === 'true'
}

function entierOuUndefined(valeur?: string): number | undefined {
  const nombre = Number(valeur)
  return Number.isInteger(nombre) && nombre > 0 ? nombre : undefined
}

export default () => {
  const scalingoApp = process.env.APP
  let baseUrl: string
  if (scalingoApp && scalingoApp.startsWith('pass-emploi-api-staging-pr')) {
    baseUrl = `https://${scalingoApp}.osc-fr1.scalingo.io`
  } else {
    baseUrl = process.env.BASE_URL as string
  }

  const databaseUrl = process.env.DATABASE_URL as string
  const { host, port, database, user, password } = parse(databaseUrl)

  const isWorker = process.env.IS_WORKER === 'true'
  const configuration = {
    environment: process.env.ENVIRONMENT,
    appJeuneActif: process.env.APP_JEUNE_ACTIF === 'true',
    isWeb: process.env.IS_WEB !== 'false',
    isWorker,
    isInMemory: process.env.IS_IN_MEMORY === 'true',
    port: process.env.PORT ? parseInt(process.env.PORT, 10) : 5000,
    database: {
      host,
      port,
      database,
      user,
      password,
      acquireConnections: process.env.DATABASE_ACQUIRE_CONNECTIONS || 10000,
      evictConnections: process.env.DATABASE_EVICT_CONNECTIONS || 10000,
      idleConnections: process.env.DATABASE_IDLE_CONNECTIONS || 10000,
      maxConnections: isWorker
        ? process.env.DATABASE_MAX_CONNECTIONS_WORKER
        : process.env.DATABASE_MAX_CONNECTIONS_WEB,
      minConnections: process.env.DATABASE_MIN_CONNECTIONS || 1
    },
    debug: process.env.DEBUG,
    logLevel: process.env.LOG_LEVEL,
    nodeEnv: process.env.NODE_ENV ?? 'production',
    frontEndUrl: process.env.FRONTEND_URL,
    noReplyContactEmail:
      process.env.NO_REPLY_CONTACT_EMAIL ?? 'no-reply@pass-emploi.beta.gouv.fr',
    baseUrl,
    poleEmploi: {
      url:
        process.env.POLE_EMPLOI_API_BASE_URL ??
        'https://api.pole-emploi.io/partenaire',
      loginUrl:
        process.env.POLE_EMPLOI_LOGIN_URL ??
        'https://entreprise.pole-emploi.fr/connexion/oauth2/access_token',
      clientId: process.env.POLE_EMPLOI_CLIENT_ID ?? '',
      clientSecret: process.env.POLE_EMPLOI_CLIENT_SECRET ?? '',
      scope: process.env.POLE_EMPLOI_SCOPE ?? ''
    },
    milo: {
      url: process.env.MILO_API_URL,
      maxNombreEvenementsBatch: process.env.MILO_MAX_NOMBRE_EVENEMENTS_BATCH,
      apiKeyDossierV1: process.env.MILO_DOSSIER_API_KEY,
      apiKeyCreerJeune: process.env.MILO_JEUNE_API_KEY,
      apiKeyDetailRendezVous: process.env.MILO_RENDEZ_VOUS_API_KEY,
      apiKeyInstanceSessionEcritureConseiller:
        process.env.MILO_INSTANCE_SESSION_ECRITURE_CONSEILLER_API_KEY,
      apiKeySessionDetailConseiller:
        process.env.MILO_SESSION_DETAIL_CONSEILLER_API_KEY,
      apiKeySessionsDetailEtListeJeune:
        process.env.MILO_SESSIONS_DETAIL_ET_LISTE_JEUNE_API_KEY,
      apiKeySessionsListeConseiller:
        process.env.MILO_SESSIONS_LISTE_CONSEILLER_API_KEY,
      apiKeyUtilisateurs: process.env.MILO_UTILISATEURS_API_KEY,
      apiKeyEnvoiEmail: process.env.MILO_ENVOI_EMAIL_API_KEY,
      urlWeb: process.env.MILO_WEB_URL,
      emailsConseillersV2: process.env.MILO_V2_EMAILS_CONSEILLERS
        ? JSON.parse(process.env.MILO_V2_EMAILS_CONSEILLERS)
        : [],
      apiV2Enabled: process.env.MILO_V2_ENABLED === 'true',
      apiV2PourTousLesUtilisateurs:
        process.env.MILO_V2_POUR_TOUS_LES_UTILISATEURS === 'true',
      apiV2PourTousLesJobs: process.env.MILO_V2_POUR_TOUS_LES_JOBS === 'true',
      apiKeyDossierCej: process.env.MILO_V2_DOSSIER_CEJ_API_KEY,
      apiKeyJwtDossierCej: process.env.MILO_V2_DOSSIER_CEJ_JWT_API_KEY,
      apiKeyJwtDossier: process.env.MILO_V2_DOSSIER_JWT_API_KEY,
      apiKeyJwtJeune: process.env.MILO_V2_JEUNE_JWT_API_KEY,
      apiKeyJwtSessions: process.env.MILO_V2_SESSIONS_JWT_API_KEY,
      apiKeySessions: process.env.MILO_V2_SESSIONS_API_KEY,
      apiKeyJwtUtilisateurs: process.env.MILO_V2_UTILISATEURS_JWT_API_KEY,
      apiKeyRdv: process.env.MILO_V2_RDV_API_KEY,
      apiKeyEvents: process.env.MILO_V2_EVENTS_API_KEY
    },
    immersion: {
      url:
        process.env.IMMERSION_API_URL ??
        'https://immersion-facile.beta.gouv.fr/api',
      apiKey: process.env.IMMERSION_API_KEY ?? ''
    },
    apprentissage: {
      url:
        process.env.APPRENTISSAGE_API_URL ??
        'https://api.apprentissage.beta.gouv.fr/api',
      apiKey: process.env.APPRENTISSAGE_API_KEY ?? ''
    },
    diagoriente: {
      url:
        process.env.DIAGORIENTE_API_URL ??
        'https://api-dev.diagoriente.fr/graphql',
      clientId: process.env.DIAGORIENTE_CLIENT_ID ?? '',
      clientSecret: process.env.DIAGORIENTE_CLIENT_SECRET ?? '',
      disabled: process.env.DIAGORIENTE_DISABLED ?? false
    },
    grist: {
      url: process.env.GRIST_API_URL,
      apiKey: process.env.GRIST_API_KEY,
      docId: process.env.GRIST_DOC_ID,
      tableServices: process.env.GRIST_TABLE_SERVICES || 'Services',
      tableSolutions: process.env.GRIST_TABLE_SOLUTIONS || 'Solutions',
      timeoutMs: process.env.GRIST_TIMEOUT_MS || 20000
    },
    jecliqueoupas: {
      url: process.env.JECLIQUEOUPAS_API_URL,
      ip: process.env.JECLIQUEOUPAS_API_IP,
      token: process.env.JECLIQUEOUPAS_API_TOKEN,
      cert: process.env.JECLIQUEOUPAS_API_CERT,
      intervalleAnalyse: process.env.JECLIQUEOUPAS_API_INTERVALLE_ANALYSE || 15
    },
    serviceCivique: {
      url:
        process.env.SERVICE_CIVIQUE_API_URL ??
        'https://api.api-engagement.beta.gouv.fr',
      apiKey: process.env.SERVICE_CIVIQUE_API_KEY ?? ''
    },
    firebase: {
      key: process.env.FIREBASE_SECRET_KEY ?? '',
      encryptionKey: process.env.CHAT_ENCRYPTION_KEY
    },
    oidc: {
      issuerUrl: process.env.OIDC_ISSUER_URL,
      issuerApiUrl: process.env.OIDC_ISSUER_API_URL,
      clientId: process.env.OIDC_CLIENT_ID,
      clientSecret: process.env.OIDC_CLIENT_SECRET,
      apiKey: process.env.OIDC_API_KEY
    },
    apiKeys: {
      keycloak: JSON.parse(process.env.API_KEY_KEYCLOAK!),
      immersion: JSON.parse(process.env.API_KEY_PARTENAIRE_IMMERSION!),
      poleEmploi: JSON.parse(process.env.API_KEY_CONSUMER_POLE_EMPLOI!),
      support: JSON.parse(process.env.API_KEY_SUPPORT!),
      admin: process.env.API_KEY_ADMIN
        ? JSON.parse(process.env.API_KEY_ADMIN)
        : []
    },
    redis: {
      url: process.env.REDIS_URL
    },
    rateLimit: {
      actif: process.env.RATE_LIMIT_ACTIF === 'true',
      redisUrl: process.env.RATE_LIMIT_REDIS_URL || undefined,
      utilisateur: {
        fenetreSecondes: entierOuUndefined(
          process.env.RATE_LIMIT_UTILISATEUR_FENETRE_SECONDES
        ),
        limites: {
          JEUNE: entierOuUndefined(
            process.env.RATE_LIMIT_UTILISATEUR_LIMITE_JEUNE
          ),
          INVITE: entierOuUndefined(
            process.env.RATE_LIMIT_UTILISATEUR_LIMITE_INVITE
          ),
          CONSEILLER: entierOuUndefined(
            process.env.RATE_LIMIT_UTILISATEUR_LIMITE_CONSEILLER
          ),
          SUPPORT: entierOuUndefined(
            process.env.RATE_LIMIT_UTILISATEUR_LIMITE_SUPPORT
          )
        }
      },
      ip: {
        fenetreSecondes: entierOuUndefined(
          process.env.RATE_LIMIT_IP_FENETRE_SECONDES
        ),
        limite: entierOuUndefined(process.env.RATE_LIMIT_IP_LIMITE)
      },
      routeCouteuse: {
        fenetreSecondes: entierOuUndefined(
          process.env.RATE_LIMIT_ROUTE_COUTEUSE_FENETRE_SECONDES
        ),
        limite: entierOuUndefined(process.env.RATE_LIMIT_ROUTE_COUTEUSE_LIMITE)
      }
    },
    brevo: {
      url: process.env.SENDINBLUE_API_URL ?? 'https://api.sendinblue.com',
      apiKey: process.env.SENDINBLUE_API_KEY ?? '',
      templates: {
        conversationsNonLues:
          process.env.SENDINBLUE_CONVERSATIONS_TEMPLATE_ID ?? '2',
        conversationsNonLuesPassEmploi:
          process.env.SENDINBLUE_CONVERSATIONS_BRSA_TEMPLATE_ID ?? '363',
        nouveauRendezvous:
          process.env.SENDINBLUE_NOUVEAU_RENDEZVOUS_TEMPLATE_ID ?? '3',
        rappelRendezvous:
          process.env.SENDINBLUE_RAPPEL_RENDEZVOUS_TEMPLATE_ID ?? '18',
        rendezVousSupprime:
          process.env.SENDINBLUE_RENDEZVOUS_SUPPRIME_TEMPLATE_ID ?? '19',
        suppressionJeuneMilo:
          process.env.SENDINBLUE_SUPPRESSION_JEUNE_MILO_ID ?? '14',
        suppressionJeuneFT1j1s:
          process.env.SENDINBLUE_SUPPRESSION_JEUNE_PE_ID ?? '17',
        suppressionBeneficiairePassEmploi:
          process.env.SENDINBLUE_BENEFICIAIRE_PASSEMPLOI_ID ?? '469',
        compteJeuneArchiveMILO:
          process.env.SENDINBLUE_COMPTE_JEUNE_ARCHIVE_MILO_ID ?? '51',
        compteJeuneArchiveFT1j1s:
          process.env.SENDINBLUE_COMPTE_JEUNE_ARCHIVE_PE_CEJ_ID ?? '369',
        compteJeuneArchiveFTNonCEJ:
          process.env.SENDINBLUE_COMPTE_JEUNE_ARCHIVE_PE_BRSA_ID ?? '386',
        creationConseillerMilo:
          process.env.BREVO_CREATION_CONSEILLER_MILO_ID ?? '264',
        compteJeuneArchiveMigration:
          process.env.SENDINBLUE_COMPTE_JEUNE_ARCHIVE_MIGRATION ?? '539'
      },
      mailingLists: {
        poleEmploi: process.env.SENDINBLUE_POLE_EMPLOI_MAILING_LIST_ID ?? 7,
        milo: process.env.SENDINBLUE_MILO_MAILING_LIST_ID ?? 8,
        brsa: process.env.SENDINBLUE_BRSA_MAILING_LIST_ID ?? 56,
        aij: process.env.SENDINBLUE_AIJ_MAILING_LIST_ID ?? 55,
        cd: process.env.SENDINBLUE_CD_MAILING_LIST_ID ?? 59,
        avenirPro: process.env.BREVO_AVENIR_PRO_MAILING_LIST_ID ?? 61,
        accompagnementIntensif:
          process.env.BREVO_ACCOMPAGNEMENT_INTENSIF_MAILING_LIST_ID ?? 62,
        accompagnementGlobal:
          process.env.BREVO_ACCOMPAGNEMENT_GLOBAL_MAILING_LIST_ID ?? 63,
        equipEmploi: process.env.BREVO_EQUIP_EMPLOI_MAILING_LIST_ID ?? 64
      }
    },
    s3: {
      endpoint: process.env.S3_ENDPOINT ?? 'https://s3.gra.perf.cloud.ovh.net',
      region: process.env.S3_REGION ?? 'gra',
      accessKeyId: process.env.S3_ACCESS_KEY_ID,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
      bucket: process.env.S3_BUCKET,
      bucket_prefix_pieces_jointes: process.env.S3_BUCKET_PREFIX_PJ ?? 'pj/'
    },
    rateLimiter: {
      dossierMilo: {
        limit: process.env.RATE_LIMITER_DOSSIER_MILO_LIMIT ?? '3',
        interval: process.env.RATE_LIMITER_DOSSIER_MILO_INTERVAL ?? '1000'
      },
      evenementsMilo: {
        limit: process.env.RATE_LIMITER_EVENEMENTS_MILO_LIMIT ?? '3',
        interval: process.env.RATE_LIMITER_EVENEMENTS_MILO_INTERVAL ?? '1000'
      },
      dossierSessionRDVMilo: {
        limit: process.env.RATE_LIMITER_DOSSIER_SESSION_RDV_MILO_LIMIT ?? '3',
        interval:
          process.env.RATE_LIMITER_DOSSIER_SESSION_RDV_MILO_INTERVAL ?? '1000'
      },
      sessionsStructureMilo: {
        limit: process.env.RATE_LIMITER_SESSIONS_STRUCTURE_MILO_LIMIT ?? '3',
        interval:
          process.env.RATE_LIMITER_SESSIONS_STRUCTURE_MILO_INTERVAL ?? '1000'
      },
      sessionsConseillerMilo: {
        limit: process.env.RATE_LIMITER_SESSIONS_CONSEILLER_MILO_LIMIT ?? '3',
        interval:
          process.env.RATE_LIMITER_SESSIONS_CONSEILLER_MILO_INTERVAL ?? '1000'
      },
      sessionsJeuneMilo: {
        limit: process.env.RATE_LIMITER_SESSIONS_JEUNE_MILO_LIMIT ?? '3',
        interval:
          process.env.RATE_LIMITER_SESSIONS_JEUNE_MILO_INTERVAL ?? '1000'
      },
      structuresMilo: {
        limit: process.env.RATE_LIMITER_STRUCTURES_MILO_LIMIT ?? '3',
        interval: process.env.RATE_LIMITER_STRUCTURES_MILO_INTERVAL ?? '1000'
      },
      notificationsPE: {
        limit: process.env.RATE_LIMITER_NOTIFICATIONS_PE_LIMIT ?? '3',
        interval: process.env.RATE_LIMITER_NOTIFICATIONS_PE_INTERVAL ?? '1000'
      },
      matomo: {
        limit: process.env.RATE_LIMITER_MATOMO_LIMIT ?? '3',
        interval: process.env.RATE_LIMITER_MATOMO_INTERVAL ?? '1000'
      },
      evenementsEngagement: {
        limit: process.env.RATE_LIMITER_AE_LIMIT ?? '10',
        interval: process.env.RATE_LIMITER_AE_INTERVAL ?? '1200'
      }
    },
    matomo: {
      siteId: process.env.MATOMO_SOCIALGOUV_SITE_ID,
      url: process.env.MATOMO_SOCIALGOUV_URL
    },
    mattermost: {
      jobWebhookUrl: process.env.MATTERMOST_JOBS_WEBHOOK_URL
    },
    monitoring: {
      dashboardUrl: process.env.MONITORING_DASHBOARD_URL
    },
    task: {
      name: process.env.TASK_NAME,
      date: process.env.TASK_DATE
    },
    jobs: {
      notificationRecherches: {
        nombreDeRequetesEnParallele:
          process.env.JOB_NOMBRE_RECHERCHES_PARALLELE ?? '5'
      },
      mailConseillers: {
        nombreDeConseillersEnParallele:
          process.env.JOB_NOMBRE_CONSEILLERS_PARALLELE ?? '100'
      },
      purgeInvites: {
        retentionJours: process.env.JOB_PURGE_INVITES_RETENTION_JOURS ?? '180',
        pourcentageInactifsMax:
          process.env.JOB_PURGE_INVITES_POURCENTAGE_INACTIFS_MAX ?? '20'
      },
      reconciliationAgencesFT: {
        dryRun: process.env.JOB_RECONCILIATION_AGENCES_FT_DRY_RUN !== 'false'
      },
      majAgencesFT: {
        dryRun: process.env.JOB_MAJ_AGENCES_FT_DRY_RUN === 'true',
        pourcentageSuppressionsMax:
          process.env.JOB_MAJ_AGENCES_FT_POURCENTAGE_SUPPRESSIONS_MAX ?? '2',
        nombreSuppressionsMin:
          process.env.JOB_MAJ_AGENCES_FT_NOMBRE_SUPPRESSIONS_MIN ?? '5'
      },
      majReferentielPlanAction: {
        dryRun: process.env.JOB_MAJ_REFERENTIEL_PLAN_ACTION_DRY_RUN === 'true'
      },
      envoiCommunications: {
        actif: process.env.ENVOI_COMMUNICATIONS_ACTIF !== 'false',
        tailleLot: process.env.ENVOI_COMMUNICATIONS_TAILLE_LOT ?? '300'
      }
    },
    version: process.env.npm_package_version ?? '0.0.0',
    features: {
      envoyerStatsMatomo: process.env.FEATURE_ENVOYER_STATS_MATOMO === 'true',
      notifierJobsMattermost:
        process.env.FEATURE_NOTIFIER_JOBS_MATTERMOST === 'true',
      notifierRendezVousMilo: process.env.FEATURE_NOTIFIER_RDV_MILO === 'true',
      recupererStructureMilo:
        process.env.FEATURE_RECUPERER_STRUCTURE_MILO === 'true',
      activerRecuperationChat: process.env.FEATURE_RECUPERATION_CHAT === 'true',
      migrationAijAvenirPro:
        process.env.FEATURE_MIGRATION_AIJ_AVENIR_PRO === 'true'
    },
    values: {
      maxRechercheConseillers: process.env.MAX_RECHERCHE_CONSEILLERS ?? '10'
    },
    headers: {
      staleIfErrorSeconds: process.env.CACHE_CONTROL_STALE_IF_ERROR_EN_SECONDES,
      maxAgeMobile: process.env.CACHE_CONTROL_MAX_AGE_APP_MOBILE_EN_SECONDES,
      maxAgeComptage: process.env.CACHE_CONTROL_MAX_AGE_COMPTAGE_EN_SECONDES,
      maxAgeReferentiels:
        process.env.CACHE_CONTROL_MAX_AGE_REFERENTIELS_EN_SECONDES,
      maxAgeCV: process.env.CACHE_CONTROL_MAX_AGE_CV_EN_SECONDES,
      maxAgeSuggestions:
        process.env.CACHE_CONTROL_MAX_AGE_SUGGESTIONS_EN_SECONDES,
      maxAgeMinimal: process.env.CACHE_CONTROL_MAX_AGE_MINIMAL_EN_SECONDES,
      staleIfErrorAgeMinimal:
        process.env.CACHE_CONTROL_STALE_IF_ERROR_MINIMAL_EN_SECONDES
    },
    recherche: {
      seuil: process.env.THRESHOLD_SEARCH_MESSAGES
    },
    remoteConfig: process.env.REMOTE_CONFIG
      ? JSON.parse(process.env.REMOTE_CONFIG)
      : {},
    prodFT: process.env.PROD_FT ? JSON.parse(process.env.PROD_FT) : undefined,
    ipClientDepuisForwarded:
      process.env.IP_CLIENT_DEPUIS_FORWARDED === 'true'
  }
  return Joi.attempt(configuration, configurationSchema)
}
