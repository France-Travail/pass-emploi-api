'use strict'

// Retire à supervision_elastic la lecture des tables et ne lui laisse que les fonctions du schéma supervision.
// Lancé à chaque déploiement par .scalingo/post-deploy.sh, et pas par une migration : une migration ne passe
// qu'une fois, or Scalingo crée ou recrée ce lecteur avec la lecture de toutes les tables.
// Sans effet si le lecteur n'existe pas. Environ 0,1 s, aucun verrou sur les tables de l'app.

const { Client } = require('pg')
const configurations = require('../src/infrastructure/sequelize/database')

// Même connexion que yarn db:migration : sequelize-cli choisit la configuration selon NODE_ENV.
const { host, port, database, username, password, dialectOptions } =
  configurations[process.env.NODE_ENV || 'development']

async function restreindreLecteur() {
  const client = new Client({
    host,
    port,
    database,
    user: username,
    password,
    ssl: dialectOptions?.ssl
  })
  await client.connect()
  try {
    const {
      rows: [{ lecteurPresent }]
    } = await client.query(
      `select exists (select 1 from pg_roles where rolname = 'supervision_elastic') as "lecteurPresent"`
    )
    if (!lecteurPresent) {
      console.log('Lecteur de supervision absent, rien à faire')
      return
    }
    await client.query('CALL supervision.restreindre_lecteur()')
    console.log('Droits du lecteur de supervision posés')
  } finally {
    await client.end()
  }
}

restreindreLecteur().catch(erreur => {
  console.error(
    `Droits du lecteur de supervision non posés : ${erreur.message}`
  )
  process.exitCode = 1
})
