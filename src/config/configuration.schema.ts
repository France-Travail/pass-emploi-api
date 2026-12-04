import * as Joi from 'joi'

export const configurationSchema = Joi.object({
  environment: Joi.string().default('development'),
  appJeuneActif: Joi.boolean().default(false),
  isWeb: Joi.boolean().required(),
  isWorker: Joi.boolean().required(),
  isInMemory: Joi.boolean(),
  port: Joi.number().required(),
  database: Joi.object({
    host: Joi.string().required(),
    port: Joi.number().required(),
    database: Joi.string().required(),
    user: Joi.string().required(),
    password: Joi.string().required(),
    acquireConnections: Joi.number().required(),
    evictConnections: Joi.number().required(),
    idleConnections: Joi.number().required(),
    maxConnections: Joi.number().required(),
    minConnections: Joi.number().required()
  }),
  debug: Joi.boolean().default(false),
  logLevel: Joi.string().default('INFO'),
  nodeEnv: Joi.string().required(),
  frontEndUrl: Joi.string().uri().required(),
  noReplyContactEmail: Joi.string().email().required(),
  baseUrl: Joi.string().uri().required(),
  poleEmploi: Joi.object({
    url: Joi.string().uri().required(),
    loginUrl: Joi.string().uri().required(),
    clientId: Joi.string().required(),
    clientSecret: Joi.string().required(),
    scope: Joi.string().required()
  }),
  milo: Joi.object({
    url: Joi.string().uri().required(),
    urlWeb: Joi.string()
      .uri()
      .description("feature flipping pour ajouter l'url du dossier du jeune"),
    maxNombreEvenementsBatch: Joi.number().required(),
    apiKeyDossierV1: Joi.string().required(),
    apiKeyCreerJeune: Joi.string().required(),
    apiKeyDetailRendezVous: Joi.string().required(),
    apiKeyInstanceSessionEcritureConseiller: Joi.string().required(),
    apiKeySessionDetailConseiller: Joi.string().required(),
    apiKeySessionsDetailEtListeJeune: Joi.string().required(),
    apiKeySessionsListeConseiller: Joi.string().required(),
    apiKeyUtilisateurs: Joi.string().required(),
    apiKeyEnvoiEmail: Joi.string().required(),
    emailsConseillersV2: Joi.array().items(Joi.string()),
    apiV2Enabled: Joi.boolean().default(false),
    apiV2PourTousLesUtilisateurs: Joi.boolean()
      .default(false)
      .description(
        'force la V2 pour tous les utilisateurs, prioritaire sur les bêta-testeurs'
      ),
    apiV2PourTousLesJobs: Joi.boolean()
      .default(false)
      .description('force la V2 pour les jobs et les tâches'),
    apiKeyDossierCej: Joi.string().required(),
    apiKeyJwtDossierCej: Joi.string().required(),
    apiKeyJwtDossier: Joi.string().required(),
    apiKeyJwtJeune: Joi.string().required(),
    apiKeyJwtSessions: Joi.string().required(),
    apiKeySessions: Joi.string().required(),
    apiKeyJwtUtilisateurs: Joi.string().required(),
    apiKeyRdv: Joi.string().required(),
    apiKeyEvents: Joi.string().required()
  }),
  immersion: {
    url: Joi.string().uri().required(),
    apiKey: Joi.string().required()
  },
  apprentissage: {
    url: Joi.string().uri().required(),
    apiKey: Joi.string().required()
  },
  diagoriente: {
    url: Joi.string().uri().required(),
    clientId: Joi.string().required(),
    clientSecret: Joi.string().required(),
    disabled: Joi.boolean().default(false)
  },
  grist: Joi.object({
    url: Joi.string().uri().required(),
    apiKey: Joi.string().required(),
    docId: Joi.string().required(),
    tableServices: Joi.string().required(),
    tableSolutions: Joi.string().required(),
    timeoutMs: Joi.number().required()
  }),
  jecliqueoupas: {
    url: Joi.string().uri().required(),
    ip: Joi.string().ip({ version: 'ipv4' }).required(),
    token: Joi.string().required(),
    cert: Joi.string().base64().required(),
    intervalleAnalyse: Joi.number()
  },
  serviceCivique: {
    url: Joi.string().uri().required(),
    apiKey: Joi.string().required()
  },
  firebase: {
    key: Joi.string().required(),
    encryptionKey: Joi.string().required()
  },
  oidc: Joi.object({
    issuerUrl: Joi.string().uri().required(),
    issuerApiUrl: Joi.string().uri().required(),
    clientId: Joi.string().required(),
    clientSecret: Joi.string().required(),
    apiKey: Joi.string().required()
  }),
  apiKeys: Joi.object({
    keycloak: Joi.array().items(Joi.string().required()).min(1).required(),
    immersion: Joi.array().items(Joi.string().required()).min(1).required(),
    poleEmploi: Joi.array().items(Joi.string().required()).min(1).required(),
    support: Joi.array().items(Joi.string().required()).min(1).required(),
    admin: Joi.array().items(Joi.string())
  }),
  redis: Joi.object({
    url: Joi.string().uri()
  }),
  rateLimit: Joi.object({
    actif: Joi.boolean(),
    redisUrl: Joi.string().optional(),
    utilisateur: Joi.object({
      fenetreSecondes: Joi.number().integer().positive().optional(),
      limites: Joi.object({
        JEUNE: Joi.number().integer().positive().optional(),
        INVITE: Joi.number().integer().positive().optional(),
        CONSEILLER: Joi.number().integer().positive().optional(),
        SUPPORT: Joi.number().integer().positive().optional()
      })
    }),
    ip: Joi.object({
      fenetreSecondes: Joi.number().integer().positive().optional(),
      limite: Joi.number().integer().positive().optional()
    }),
    routeCouteuse: Joi.object({
      fenetreSecondes: Joi.number().integer().positive().optional(),
      limite: Joi.number().integer().positive().optional()
    })
  }),
  brevo: Joi.object({
    url: Joi.string().uri().required(),
    apiKey: Joi.string().required(),
    templates: Joi.object({
      conversationsNonLues: Joi.number().required(),
      conversationsNonLuesPassEmploi: Joi.number().required(),
      creationConseillerMilo: Joi.number().required(),
      nouveauRendezvous: Joi.number().required(),
      rappelRendezvous: Joi.number().required(),
      rendezVousSupprime: Joi.number().required(),
      suppressionJeuneMilo: Joi.number().required(),
      suppressionJeuneFT1j1s: Joi.number().required(),
      suppressionBeneficiairePassEmploi: Joi.number().required(),
      compteJeuneArchiveMILO: Joi.number().required(),
      compteJeuneArchiveFT1j1s: Joi.number().required(),
      compteJeuneArchiveFTNonCEJ: Joi.number().required(),
      compteJeuneArchiveMigration: Joi.number().required()
    }),
    mailingLists: Joi.object({
      poleEmploi: Joi.number().required(),
      milo: Joi.number().required(),
      brsa: Joi.number().required(),
      aij: Joi.number().required(),
      cd: Joi.number().required(),
      avenirPro: Joi.number().required(),
      accompagnementIntensif: Joi.number().required(),
      accompagnementGlobal: Joi.number().required(),
      equipEmploi: Joi.number().required()
    })
  }),
  s3: Joi.object({
    endpoint: Joi.string().required(),
    region: Joi.string().required(),
    accessKeyId: Joi.string().required(),
    secretAccessKey: Joi.string().required(),
    bucket: Joi.string().required(),
    bucket_prefix_pieces_jointes: Joi.string().required()
  }),
  rateLimiter: Joi.object({
    dossierMilo: Joi.object({
      limit: Joi.number().required(),
      interval: Joi.number().required()
    }),
    evenementsMilo: Joi.object({
      limit: Joi.number().required(),
      interval: Joi.number().required()
    }),
    dossierSessionRDVMilo: Joi.object({
      limit: Joi.number().required(),
      interval: Joi.number().required()
    }),
    sessionsStructureMilo: Joi.object({
      limit: Joi.number().required(),
      interval: Joi.number().required()
    }),
    sessionsConseillerMilo: Joi.object({
      limit: Joi.number().required(),
      interval: Joi.number().required()
    }),
    sessionsJeuneMilo: Joi.object({
      limit: Joi.number().required(),
      interval: Joi.number().required()
    }),
    structuresMilo: Joi.object({
      limit: Joi.number().required(),
      interval: Joi.number().required()
    }),
    notificationsPE: Joi.object({
      limit: Joi.number().required(),
      interval: Joi.number().required()
    }),
    matomo: Joi.object({
      limit: Joi.number().required(),
      interval: Joi.number().required()
    }),
    evenementsEngagement: Joi.object({
      limit: Joi.number().required(),
      interval: Joi.number().required()
    })
  }),
  matomo: Joi.object({
    siteId: Joi.number().required(),
    url: Joi.string().uri().required()
  }),
  mattermost: Joi.object({ jobWebhookUrl: Joi.string().uri().required() }),
  monitoring: Joi.object({ dashboardUrl: Joi.string().uri().required() }),
  task: Joi.object({
    name: Joi.string(),
    date: Joi.string().isoDate()
  }),
  jobs: Joi.object({
    notificationRecherches: Joi.object({
      nombreDeRequetesEnParallele: Joi.number().required()
    }),
    mailConseillers: Joi.object({
      nombreDeConseillersEnParallele: Joi.number().required()
    }),
    purgeInvites: Joi.object({
      retentionJours: Joi.number().required(),
      pourcentageInactifsMax: Joi.number().required()
    }),
    reconciliationAgencesFT: Joi.object({
      dryRun: Joi.boolean().required()
    }),
    majAgencesFT: Joi.object({
      dryRun: Joi.boolean().required(),
      pourcentageSuppressionsMax: Joi.number().required(),
      nombreSuppressionsMin: Joi.number().required()
    }),
    majReferentielPlanAction: Joi.object({
      dryRun: Joi.boolean().required()
    }),
    envoiCommunications: Joi.object({
      actif: Joi.boolean().required(),
      tailleLot: Joi.number().required()
    })
  }),
  version: Joi.string().required(),
  features: Joi.object({
    envoyerStatsMatomo: Joi.boolean(),
    notifierJobsMattermost: Joi.boolean(),
    notifierRendezVousMilo: Joi.boolean(),
    recupererStructureMilo: Joi.boolean(),
    activerRecuperationChat: Joi.boolean(),
    migrationAijAvenirPro: Joi.boolean()
  }),
  values: Joi.object({
    maxRechercheConseillers: Joi.number()
  }),
  headers: Joi.object({
    staleIfErrorSeconds: Joi.number().required(),
    maxAgeMobile: Joi.number().required(),
    maxAgeComptage: Joi.number().required(),
    maxAgeReferentiels: Joi.number().required(),
    maxAgeCV: Joi.number().required(),
    maxAgeSuggestions: Joi.number().required(),
    maxAgeMinimal: Joi.number().required(),
    staleIfErrorAgeMinimal: Joi.number().required()
  }),
  recherche: Joi.object({
    seuil: Joi.number().required()
  }),
  remoteConfig: Joi.object(),
  prodFT: Joi.object(),
  ipClientDepuisForwarded: Joi.boolean().default(false)
})
