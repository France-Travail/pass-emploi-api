import { Inject, Injectable } from '@nestjs/common'
import { QueryTypes, Sequelize } from 'sequelize'
import {
  BilanLot,
  JobParLotsHandler
} from '../../building-blocks/types/job-par-lots-handler'
import { NonTrouveError } from '../../building-blocks/types/domain-error'
import { isFailure, isSuccess } from '../../building-blocks/types/result'
import {
  CodesCentresInteretRequisToken,
  trouverCentresInteretManquants
} from '../../domain/orientation/centres-interet-requis'
import {
  Planificateur,
  PlanificateurRepositoryToken,
  ProcessJobType
} from '../../domain/planificateur'
import { SuiviJob, SuiviJobServiceToken } from '../../domain/suivi-job'
import { FicheMetierRomeDto } from '../../infrastructure/clients/dto/pole-emploi.dto'
import { PoleEmploiClient } from '../../infrastructure/clients/pole-emploi-client'
import { ReferentielRomeCentreInteretSqlModel } from '../../infrastructure/sequelize/models/referentiel-rome-centre-interet.sql-model'
import { ReferentielRomeFicheMetierCentreInteretSqlModel } from '../../infrastructure/sequelize/models/referentiel-rome-fiche-metier-centre-interet.sql-model'
import { ReferentielRomeFicheMetierSqlModel } from '../../infrastructure/sequelize/models/referentiel-rome-fiche-metier.sql-model'
import { SequelizeInjectionToken } from '../../infrastructure/sequelize/providers'
import { DateService } from '../../utils/date-service'
import { rootLogger, toEcsError } from '../../utils/logger.module'
import {
  versCentresInteret,
  versFicheMetier,
  versLiensCentresInteret
} from './mappers/referentiel-rome-fiche-metier.mapper'

export const TAILLE_LOT_IMPORT_FICHES_ROME = 100
// Quota de l'API ROME de France Travail en prod : 1 req/s (la recette en accepte davantage)
export const PAUSE_ENTRE_APPELS_FICHES_ROME_MS = 1000

type RecuperationFiche =
  | { statut: 'recuperee'; fiche: FicheMetierRomeDto }
  | { statut: 'introuvable' }
  | { statut: 'echec'; erreur: unknown }

type FicheEnEchec = { code: string; erreur: unknown }

// TODO: fusionner avec MAJ_REFERENTIEL_ROME (un seul job, un seul appel de liste) en déplaçant les
// appellations de referentiel_metier_rome dans une table liée à referentiel_rome_fiche_metier. Pas fait
// maintenant : option A, l'autocomplétion et l'immersion dépendent de la table actuelle.
@Injectable()
@ProcessJobType(Planificateur.JobType.MAJ_REFERENTIEL_ROME_FICHES_METIER)
export class MajReferentielRomeFichesMetierJobHandler extends JobParLotsHandler<Planificateur.JobMajReferentielRomeFichesMetier> {
  protected readonly tailleLot = TAILLE_LOT_IMPORT_FICHES_ROME

  constructor(
    @Inject(SuiviJobServiceToken)
    suiviJobService: SuiviJob.Service,
    dateService: DateService,
    @Inject(PlanificateurRepositoryToken)
    planificateurRepository: Planificateur.Repository,
    private readonly poleEmploiClient: PoleEmploiClient,
    @Inject(SequelizeInjectionToken) private readonly sequelize: Sequelize,
    @Inject(CodesCentresInteretRequisToken)
    private readonly codesCentresInteretRequis: readonly string[]
  ) {
    super(
      Planificateur.JobType.MAJ_REFERENTIEL_ROME_FICHES_METIER,
      suiviJobService,
      planificateurRepository,
      dateService
    )
  }

  async handle(
    job: Planificateur.Job<Planificateur.JobMajReferentielRomeFichesMetier>
  ): Promise<SuiviJob> {
    const maintenant = this.dateService.now()
    const contenu = job.contenu ?? {}
    if (
      !contenu.apresId &&
      (await this.planificateurRepository.chaineDeLotsEnCours(this.jobType))
    ) {
      return {
        jobType: this.jobType,
        dateExecution: maintenant,
        succes: true,
        resultat: { chaineDejaEnCours: true },
        nbErreurs: 0,
        tempsExecution: DateService.calculerTempsExecution(maintenant),
        intermediaire: false
      }
    }
    return super.handle({ ...job, contenu })
  }

  protected async recupererLot(
    contenu: Planificateur.JobMajReferentielRomeFichesMetier,
    taille: number
  ): Promise<string[]> {
    const codes = await this.recupererLesCodesATraiter()
    const apresId = contenu.apresId
    const suivants = apresId ? codes.filter(code => code > apresId) : codes
    return suivants.slice(0, taille)
  }

  protected async traiterLot(
    _contenu: Planificateur.JobMajReferentielRomeFichesMetier,
    codes: string[]
  ): Promise<BilanLot> {
    const bilanImport = await this.importerLesFiches(codes)
    const estLeDernierLot = codes.length < TAILLE_LOT_IMPORT_FICHES_ROME
    if (!estLeDernierLot) return bilanImport

    const bilanControle = await this.controlerLesCentresInteretRequis()
    return additionner(bilanImport, bilanControle)
  }

  // Une liste incomplète ne doit pas désactiver de fiche : seul l'appel unitaire en décide
  private async recupererLesCodesATraiter(): Promise<string[]> {
    const codesDeLaListe = await this.recupererLaListe()
    const fichesActives = await ReferentielRomeFicheMetierSqlModel.findAll({
      attributes: ['codeRome'],
      where: { active: true },
      raw: true
    })
    const codes = new Set([
      ...codesDeLaListe,
      ...fichesActives.map(fiche => fiche.codeRome)
    ])
    return [...codes].sort(comparerCommeLeCurseur)
  }

  private async recupererLaListe(): Promise<string[]> {
    const resultat = await this.poleEmploiClient.getCodesMetiersRome()
    if (isFailure(resultat)) {
      throw new Error(
        `Récupération de la liste des fiches métier ROME échouée : ${resultat.error.message}`
      )
    }
    return resultat.data
  }

  private async garderLesAbsentsDeLaListe(
    codes: string[],
    bilan: BilanLot
  ): Promise<string[]> {
    if (!codes.length) return []
    try {
      const codesDeLaListe = new Set(await this.recupererLaListe())
      return codes.filter(code => !codesDeLaListe.has(code))
    } catch (e) {
      rootLogger.error(
        { context: this.jobType, error: toEcsError(e) },
        'Liste des fiches métier ROME indisponible : aucune fiche introuvable désactivée'
      )
      bilan.nbEtapesEnEchec += 1
      return []
    }
  }

  private async importerLesFiches(codes: string[]): Promise<BilanLot> {
    const maintenant = this.dateService.nowJs()
    const bilan = bilanVide()

    const premierePasse = await this.recupererLesFiches(codes)
    const relance = await this.recupererLesFiches(
      premierePasse.enEchec.map(({ code }) => code)
    )
    const fiches = [...premierePasse.fiches, ...relance.fiches]
    const codesIntrouvables = [
      ...premierePasse.codesIntrouvables,
      ...relance.codesIntrouvables
    ]
    const enEchec = relance.enEchec
    bilan.nbIntrouvables = codesIntrouvables.length
    bilan.nbRelancees = premierePasse.enEchec.length
    bilan.nbFichesEnEchec = enEchec.length

    if (enEchec.length) {
      rootLogger.error(
        {
          context: this.jobType,
          labels: { codes_rome_en_echec: enEchec.map(({ code }) => code) },
          error: toEcsError(enEchec[0].erreur)
        },
        'Échec de la récupération de fiches métier ROME après une relance'
      )
    }
    const codesADesactiver = await this.garderLesAbsentsDeLaListe(
      codesIntrouvables,
      bilan
    )
    if (!fiches.length && !codesADesactiver.length) return finaliser(bilan)

    try {
      const fichesARecopier = fiches.map(fiche =>
        versFicheMetier(fiche, maintenant)
      )
      const liens = fiches.flatMap(versLiensCentresInteret)

      await this.sequelize.transaction(async transaction => {
        await ReferentielRomeCentreInteretSqlModel.bulkCreate(
          versCentresInteret(fiches, maintenant),
          { transaction, updateOnDuplicate: ['libelle', 'dateMaj'] }
        )
        await ReferentielRomeFicheMetierSqlModel.bulkCreate(fichesARecopier, {
          transaction,
          updateOnDuplicate: [
            'libelle',
            'definition',
            'accesEmploi',
            'riasecMajeur',
            'contextesTravail',
            'active',
            'dateMaj'
          ]
        })
        await ReferentielRomeFicheMetierCentreInteretSqlModel.destroy({
          where: { codeRome: fiches.map(fiche => fiche.code) },
          transaction
        })
        await ReferentielRomeFicheMetierCentreInteretSqlModel.bulkCreate(
          liens,
          { transaction }
        )
        const [nbDesactivees] = await ReferentielRomeFicheMetierSqlModel.update(
          { active: false, dateMaj: maintenant },
          {
            where: { codeRome: codesADesactiver, active: true },
            transaction
          }
        )
        bilan.nbDesactivees = nbDesactivees
      })

      bilan.nbTraites = fiches.length
      bilan.nbObsoletes = fiches.filter(fiche => fiche.obsolete).length
      bilan.nbLiens = liens.length
      bilan.nbSansPrincipal = fiches.filter(
        fiche => !fiche.centresInteretsLies?.some(lien => lien.principal)
      ).length
    } catch (e) {
      rootLogger.error(
        {
          context: this.jobType,
          labels: {
            codes_rome: [
              ...fiches.map(fiche => fiche.code),
              ...codesADesactiver
            ]
          },
          error: toEcsError(e)
        },
        "Échec de l'écriture d'un lot de fiches métier ROME"
      )
      bilan.nbFichesEnEchec += fiches.length + codesADesactiver.length
      bilan.nbDesactivees = 0
    }
    return finaliser(bilan)
  }

  private async recupererLesFiches(codes: string[]): Promise<{
    fiches: FicheMetierRomeDto[]
    codesIntrouvables: string[]
    enEchec: FicheEnEchec[]
  }> {
    const fiches: FicheMetierRomeDto[] = []
    const codesIntrouvables: string[] = []
    const enEchec: FicheEnEchec[] = []

    for (const code of codes) {
      const recuperation = await this.recupererUneFiche(code)
      if (recuperation.statut === 'recuperee') {
        fiches.push(recuperation.fiche)
      } else if (recuperation.statut === 'introuvable') {
        codesIntrouvables.push(code)
      } else {
        enEchec.push({ code, erreur: recuperation.erreur })
      }
    }
    return { fiches, codesIntrouvables, enEchec }
  }

  private async recupererUneFiche(code: string): Promise<RecuperationFiche> {
    const recuperation = await this.appelerLeClient(code)
    await this.dateService.attendre(PAUSE_ENTRE_APPELS_FICHES_ROME_MS)
    return recuperation
  }

  private async appelerLeClient(code: string): Promise<RecuperationFiche> {
    try {
      const resultat = await this.poleEmploiClient.getFicheMetierRome(code)
      if (isSuccess(resultat)) {
        return { statut: 'recuperee', fiche: resultat.data }
      }
      if (resultat.error.code === NonTrouveError.CODE) {
        return { statut: 'introuvable' }
      }
      return { statut: 'echec', erreur: resultat.error }
    } catch (e) {
      return { statut: 'echec', erreur: e }
    }
  }

  private async controlerLesCentresInteretRequis(): Promise<BilanLot> {
    const bilan = bilanVide()
    if (!this.codesCentresInteretRequis.length) return bilan

    try {
      const lignes = await this.sequelize.query<{
        code_centre_interet: string
      }>(
        `SELECT DISTINCT lien.code_centre_interet
         FROM referentiel_rome_fiche_metier_centre_interet lien
         JOIN referentiel_rome_fiche_metier fiche ON fiche.code_rome = lien.code_rome
         WHERE fiche.active = true`,
        { type: QueryTypes.SELECT }
      )
      const manquants = trouverCentresInteretManquants(
        this.codesCentresInteretRequis,
        new Set(lignes.map(ligne => ligne.code_centre_interet))
      )
      if (manquants.length) {
        rootLogger.error(
          {
            context: this.jobType,
            labels: { centres_interet_manquants: manquants }
          },
          "Centres d'intérêt requis absents des fiches métier ROME actives"
        )
        bilan.nbEtapesEnEchec = 1
        bilan.nbCentresInteretManquants = manquants.length
      }
    } catch (e) {
      rootLogger.error(
        { context: this.jobType, error: toEcsError(e) },
        "Échec du contrôle des centres d'intérêt requis"
      )
      bilan.nbEtapesEnEchec = 1
    }
    return finaliser(bilan)
  }
}

function comparerCommeLeCurseur(a: string, b: string): number {
  if (a === b) return 0
  return a < b ? -1 : 1
}

function bilanVide(): BilanLot {
  return {
    nbTraites: 0,
    nbEchecs: 0,
    nbFichesEnEchec: 0,
    nbEtapesEnEchec: 0,
    nbIntrouvables: 0,
    nbRelancees: 0,
    nbObsoletes: 0,
    nbLiens: 0,
    nbSansPrincipal: 0,
    nbDesactivees: 0,
    nbCentresInteretManquants: 0
  }
}

function finaliser(bilan: BilanLot): BilanLot {
  return {
    ...bilan,
    nbEchecs: bilan.nbFichesEnEchec + bilan.nbEtapesEnEchec
  }
}

function additionner(...bilans: BilanLot[]): BilanLot {
  const total = bilanVide()
  for (const bilan of bilans) {
    for (const [compteur, valeur] of Object.entries(bilan)) {
      total[compteur] += valeur
    }
  }
  return total
}
