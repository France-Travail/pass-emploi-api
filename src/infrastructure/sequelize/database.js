// Configuration de sequelize-cli (migrations et seeders).
const url = new URL(process.env.DATABASE_URL)

module.exports = {
  development: {
    username: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.slice(1),
    host: url.hostname,
    port: Number(url.port || 5432),
    dialect: 'postgres',
    migrationStorageTableName: 'sequelize_meta',
    seederStorageTableName: 'sequelize_seeder',
    seederStorage: 'sequelize',
    logging: false
  }
}
