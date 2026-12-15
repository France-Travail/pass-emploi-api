import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException
} from '@nestjs/common'
import * as APM from 'elastic-apm-node'
import { DateTime } from 'luxon'
import { col, Op } from 'sequelize'
import { Result, isFailure } from '../../building-blocks/types/result'
import { StructureConseillerMiloDto } from '../../infrastructure/clients/dto/milo.dto'
import { OidcClient } from 'src/infrastructure/clients/oidc-client.db'
import { MiloClient } from '../../infrastructure/clients/milo/milo-client'
import { getAPMInstance } from '../../infrastructure/monitoring/apm.init'
import { ConseillerSqlModel } from '../../infrastructure/sequelize/models/conseiller.sql-model'
import { StructureMiloSqlModel } from '../../infrastructure/sequelize/models/structure-milo.sql-model'
import { RegionSqlModel } from '../../infrastructure/sequelize/models/region.sql-model'
import { DateService } from '../../utils/date-service'
import { buildError } from '../../utils/logger.module'
import { Conseiller } from './conseiller'
import { AsSql } from '../../infrastructure/sequelize/types'
import { AgenceSqlModel } from '../../infrastructure/sequelize/models/agence.sql-model'
import { StructureMilo } from './structure.milo'
import { Profil } from '../profil'

export const ConseillerMiloRepositoryToken = 'ConseillerMiloRepositoryToken'

export interface ConseillerMilo {
  id: string
  structure: StructureMilo
}

export interface ConseillerMiloModifie {
  id: string
  idAgence?: string | null
  idStructure?: string | null
  dateVerificationStructureMilo?: DateTime
}

export namespace ConseillerMilo {
  export interface Repository {
    get(idConseiller: string): Promise<Result<ConseillerMilo>>
    save(conseiller: ConseillerMiloModifie): Promise<void>
    structureExiste(idStructure: string): Promise<boolean>
  }

  @Injectable()
  export class Service {
    private logger: Logger
    private apmService: APM.Agent

    constructor(
      @Inject(ConseillerMiloRepositoryToken)
      private conseillerMiloRepository: Conseiller.Milo.Repository,
      private miloClient: MiloClient,
      private oidcClient: OidcClient,
      private dateService: DateService
    ) {
      this.logger = new Logger('ConseillerMiloService')
      this.apmService = getAPMInstance()
    }

    async recupererEtMettreAJourStructure(
      idConseiller: string,
      accessToken: string
    ): Promise<void> {
      const maintenant = this.dateService.now()
      const conseillerModifie: ConseillerMiloModifie = {
        id: idConseiller,
        dateVerificationStructureMilo: maintenant
      }

      try {
        const conseillerSql = await ConseillerSqlModel.findByPk(idConseiller)

        // Conseiller introuvable
        if (!conseillerSql) {
          return
        }

        if (
          await this.reserverVerificationStructure(idConseiller, maintenant)
        ) {
          const idpToken = await this.oidcClient.exchangeToken(
            accessToken,
            Profil.Structure.MILO
          )
          const resultStructureMiloConseiller =
            await this.miloClient.getStructureConseiller(idpToken)

          if (isFailure(resultStructureMiloConseiller)) {
            await this.conseillerMiloRepository.save(conseillerModifie)
            return
          }

          const codeStructure = resultStructureMiloConseiller.data.code
          const conseillerSansAgence = !Boolean(conseillerSql.idAgence)

          if (conseillerSansAgence) {
            conseillerModifie.idAgence = codeStructure
          }
          conseillerModifie.idStructure = codeStructure

          const structureModifiee =
            conseillerSql.idStructureMilo !== codeStructure
          if (structureModifiee) {
            const structureExiste =
              await this.conseillerMiloRepository.structureExiste(codeStructure)

            if (!structureExiste) {
              const codeStructureAjouteeOuNull =
                await this.ajouterLaNouvelleStructureSiInfosSuffisantes(
                  resultStructureMiloConseiller.data
                )

              if (conseillerSansAgence) {
                conseillerModifie.idAgence = codeStructureAjouteeOuNull
              }
              conseillerModifie.idStructure = codeStructureAjouteeOuNull
            }
          }

          await this.conseillerMiloRepository.save(conseillerModifie)
        }
      } catch (e) {
        if (e instanceof ForbiddenException) {
          await this.conseillerMiloRepository.save(conseillerModifie)
          return
        }
        this.logger.error(
          buildError(
            `La récupération de la structure Milo du conseiller ${idConseiller} a échoué`,
            e
          )
        )
        this.apmService.captureError(e)

        await this.conseillerMiloRepository.save(conseillerModifie)

        if (e instanceof UnauthorizedException) {
          throw e
        }
      }
    }

    private async reserverVerificationStructure(
      idConseiller: string,
      maintenant: DateTime
    ): Promise<boolean> {
      const [nombreReserve] = await ConseillerSqlModel.update(
        { dateVerificationStructureMilo: maintenant.toJSDate() },
        {
          where: {
            id: idConseiller,
            [Op.or]: [
              { dateVerificationStructureMilo: null },
              {
                dateVerificationStructureMilo: {
                  [Op.lt]: col('date_derniere_connexion')
                }
              },
              {
                dateVerificationStructureMilo: {
                  [Op.lt]: maintenant.minus({ hours: 24 }).toJSDate()
                }
              }
            ]
          }
        }
      )
      return nombreReserve === 1
    }

    private async ajouterLaNouvelleStructureSiInfosSuffisantes(
      structureMilo: StructureConseillerMiloDto
    ): Promise<string | null> {
      try {
        const PREFIX_CODE_DOM = '97'
        let codeDepartement = structureMilo.code.substring(0, 2)
        if (codeDepartement == PREFIX_CODE_DOM) {
          codeDepartement = structureMilo.code.substring(0, 3)
        }

        const structureDansLeDepartementSql =
          await StructureMiloSqlModel.findOne({
            where: {
              codeDepartement
            }
          })

        if (!structureDansLeDepartementSql) {
          return null
        }
        const structureACreer: AsSql<StructureMiloSqlModel> = {
          id: structureMilo.code,
          nomOfficiel: structureMilo.nomOfficiel,
          nomUsuel: structureMilo.nomUsuel,
          nomRegion: structureDansLeDepartementSql.nomRegion,
          codeRegion: structureDansLeDepartementSql.codeRegion,
          nomDepartement: structureDansLeDepartementSql.nomDepartement,
          codeDepartement: structureDansLeDepartementSql.codeDepartement,
          timezone: structureDansLeDepartementSql.timezone
        }

        const regionSql = structureDansLeDepartementSql.codeRegion
          ? await RegionSqlModel.findByPk(
              structureDansLeDepartementSql.codeRegion
            )
          : null
        const nomRegion = regionSql?.libelle ?? null

        const TAILLE_PREFIX_DEPARTEMENT = 25
        const nomDepartementSansPrefixe =
          structureDansLeDepartementSql.nomDepartement?.substring(
            0,
            TAILLE_PREFIX_DEPARTEMENT
          ) === 'Structure départementale '
            ? structureDansLeDepartementSql.nomDepartement?.substring(
                TAILLE_PREFIX_DEPARTEMENT
              )
            : structureDansLeDepartementSql.nomDepartement

        const agenceACreer: AsSql<AgenceSqlModel> = {
          id: structureMilo.code,
          nomAgence: structureMilo.nomOfficiel,
          nomUsuel: structureMilo.nomUsuel,
          nomRegion: nomRegion ?? 'INCONNU',
          codeRegion: structureDansLeDepartementSql.codeRegion,
          nomDepartement: nomDepartementSansPrefixe,
          codeDepartement:
            structureDansLeDepartementSql.codeDepartement ?? '99',
          codeSafir: null,
          timezone: structureDansLeDepartementSql.timezone,
          structure: Profil.Structure.MILO
        }

        await StructureMiloSqlModel.create(structureACreer)
        await AgenceSqlModel.create(agenceACreer)
        return structureMilo.code
      } catch (e) {
        this.logger.warn(e)
      }
      return null
    }
  }
}
