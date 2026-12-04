// Seul endroit qui lit process.env : le reste du code passe par ConfigService.
export interface Configuration {
  port: number
  isWeb: boolean
  isWorker: boolean
  databaseUrl: string
  redisUrl: string
  oidc: { issuerUrl: string }
  firebase: { cleServiceAccount: string }
  rappelsActions: { cron: string }
}

export default (): Configuration => ({
  port: parseInt(process.env.PORT ?? '5000', 10),
  isWeb: process.env.IS_WEB !== 'false',
  isWorker: process.env.IS_WORKER === 'true',
  databaseUrl: obligatoire('DATABASE_URL'),
  redisUrl: obligatoire('REDIS_URL'),
  oidc: { issuerUrl: obligatoire('OIDC_ISSUER_URL') },
  // JSON du compte de service Firebase (console Firebase > Paramètres > Comptes de service)
  firebase: { cleServiceAccount: obligatoire('FIREBASE_SECRET_KEY') },
  rappelsActions: { cron: process.env.CRON_RAPPELS_ACTIONS ?? '0 8 * * *' }
})

function obligatoire(nom: string): string {
  const valeur = process.env[nom]
  if (!valeur) throw new Error(`Variable d'environnement ${nom} manquante`)
  return valeur
}
