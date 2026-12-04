import { DateTime } from 'luxon'
import { QueryTypes } from 'sequelize'
import { Sequelize } from 'sequelize-typescript'
import { TIME_ZONE_EUROPE_PARIS } from '../../../../config/configuration'
import {
  ANALYTICS_AE_MENSUELS_TABLE_NAME,
  ANALYTICS_UTILISATEURS_MENSUELS_TABLE_NAME
} from './3-0-migrate-schema'

export interface VolumetrieDuMois {
  nbLignesUtilisateurs: number
  nbLignesAE: number
}

export function moisPrecedent(maintenant: DateTime): DateTime {
  return maintenant
    .setZone(TIME_ZONE_EUROPE_PARIS)
    .startOf('month')
    .minus({ months: 1 })
}

export function formaterMois(mois: DateTime): string {
  return mois.startOf('month').toISODate()
}

export async function estDejaCharge(
  connexion: Sequelize,
  mois: DateTime
): Promise<boolean> {
  const [{ existe }] = await connexion.query<{ existe: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM ${ANALYTICS_AE_MENSUELS_TABLE_NAME} WHERE mois = :mois) AS existe;`,
    { replacements: { mois: formaterMois(mois) }, type: QueryTypes.SELECT }
  )
  return existe
}

export async function chargerLesVuesDuMois(
  connexion: Sequelize,
  mois: DateTime
): Promise<VolumetrieDuMois> {
  const replacements = { mois: formaterMois(mois) }

  return connexion.transaction(async transaction => {
    // Deux calculs simultanés du même mois ne voient pas les lignes l'un de l'autre :
    // chacun insérerait les siennes. Ce verrou les sérialise sans bloquer les lectures.
    await connexion.query(
      `LOCK TABLE ${ANALYTICS_UTILISATEURS_MENSUELS_TABLE_NAME}, ${ANALYTICS_AE_MENSUELS_TABLE_NAME} IN SHARE ROW EXCLUSIVE MODE;`,
      { transaction }
    )

    await connexion.query(
      `
        CREATE TEMPORARY TABLE ae_du_mois ON COMMIT DROP AS
        SELECT id_utilisateur,
               type_utilisateur,
               structure,
               dispositif,
               code,
               (date_evenement AT TIME ZONE 'Europe/Paris')::date AS jour_paris,
               count(*)                                            AS nb_ae
        FROM evenement_engagement
        WHERE structure IS NOT NULL
          AND structure != 'PASS_EMPLOI'
          AND date_evenement >= (:mois::timestamp AT TIME ZONE 'Europe/Paris')
          AND date_evenement < ((:mois::date + interval '1 month')::timestamp AT TIME ZONE 'Europe/Paris')
        GROUP BY id_utilisateur, type_utilisateur, structure, dispositif, code, jour_paris;
      `,
      { replacements, transaction }
    )

    await connexion.query(
      `
        DELETE FROM ${ANALYTICS_UTILISATEURS_MENSUELS_TABLE_NAME} WHERE mois = :mois;
        DELETE FROM ${ANALYTICS_AE_MENSUELS_TABLE_NAME} WHERE mois = :mois;
      `,
      { replacements, transaction }
    )

    const [, nbLignesUtilisateurs] = await connexion.query(
      `
        INSERT INTO ${ANALYTICS_UTILISATEURS_MENSUELS_TABLE_NAME}
          (mois, id_utilisateur, type_utilisateur, structure, dispositif, nb_ae, nb_jours, codes)
        SELECT :mois::date,
               id_utilisateur,
               type_utilisateur,
               structure,
               dispositif,
               sum(nb_ae),
               count(DISTINCT jour_paris),
               COALESCE(array_agg(DISTINCT code ORDER BY code) FILTER (WHERE code IS NOT NULL), '{}')
        FROM ae_du_mois
        GROUP BY id_utilisateur, type_utilisateur, structure, dispositif;
      `,
      { replacements, transaction }
    )

    const [, nbLignesAE] = await connexion.query(
      `
        INSERT INTO ${ANALYTICS_AE_MENSUELS_TABLE_NAME}
          (mois, structure, dispositif, type_utilisateur, code, nb_ae, nb_utilisateurs)
        SELECT :mois::date,
               structure,
               dispositif,
               type_utilisateur,
               code,
               sum(nb_ae),
               count(DISTINCT id_utilisateur)
        FROM ae_du_mois
        GROUP BY structure, dispositif, type_utilisateur, code;
      `,
      { replacements, transaction }
    )

    return {
      nbLignesUtilisateurs: nbLignesUtilisateurs as number,
      nbLignesAE: nbLignesAE as number
    }
  })
}
