import { Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'
import { Transaction, WhereOptions } from 'sequelize'
import { VerificationStatutFT } from '../../../domain/jeune/verification-statut-ft'
import { JeuneSqlModel } from '../../sequelize/models/jeune.sql-model'

const ATTRIBUTS = [
  'id',
  'structure',
  'dispositif',
  'idConseiller',
  'dateVerificationStatutFT',
  'dateEchecVerificationStatutFT',
  'statutFTAReverifier'
]

@Injectable()
export class VerificationStatutFTSqlRepository
  implements VerificationStatutFT.Repository
{
  async get(idJeune: string): Promise<VerificationStatutFT | undefined> {
    return this.trouver({ id: idJeune }, false)
  }

  // Le verrou ne vaut que dans une transaction (CLS) : hors transaction, il
  // tombe à la fin de la requête
  async getPourMiseAJour(
    idAuthentification: string
  ): Promise<VerificationStatutFT | undefined> {
    return this.trouver({ idAuthentification }, true)
  }

  async save(verification: VerificationStatutFT): Promise<void> {
    await JeuneSqlModel.update(
      {
        dispositif: verification.dispositif,
        dateVerificationStatutFT:
          verification.dateVerification?.toJSDate() ?? null,
        dateEchecVerificationStatutFT:
          verification.dateEchec?.toJSDate() ?? null,
        statutFTAReverifier: verification.aReverifier
      },
      { where: { id: verification.idJeune } }
    )
  }

  private async trouver(
    where: WhereOptions,
    verrouiller: boolean
  ): Promise<VerificationStatutFT | undefined> {
    const jeuneSql = await JeuneSqlModel.findOne({
      where,
      attributes: ATTRIBUTS,
      ...(verrouiller ? { lock: Transaction.LOCK.UPDATE } : {})
    })
    if (!jeuneSql) return undefined

    return {
      idJeune: jeuneSql.id,
      structure: jeuneSql.structure,
      dispositif: jeuneSql.dispositif,
      aUnConseiller: Boolean(jeuneSql.idConseiller),
      dateVerification: jeuneSql.dateVerificationStatutFT
        ? DateTime.fromJSDate(jeuneSql.dateVerificationStatutFT)
        : undefined,
      dateEchec: jeuneSql.dateEchecVerificationStatutFT
        ? DateTime.fromJSDate(jeuneSql.dateEchecVerificationStatutFT)
        : undefined,
      aReverifier: Boolean(jeuneSql.statutFTAReverifier)
    }
  }
}
