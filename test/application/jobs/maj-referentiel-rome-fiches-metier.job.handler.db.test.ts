import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import {
  MajReferentielRomeFichesMetierJobHandler,
  PAUSE_ENTRE_APPELS_FICHES_ROME_MS,
  TAILLE_LOT_IMPORT_FICHES_ROME
} from 'src/application/jobs/maj-referentiel-rome-fiches-metier.job.handler.db'
import {
  ErreurHttp,
  NonTrouveError
} from 'src/building-blocks/types/domain-error'
import { failure, success } from 'src/building-blocks/types/result'
import { Planificateur } from 'src/domain/planificateur'
import { SuiviJob } from 'src/domain/suivi-job'
import { FicheMetierRomeDto } from 'src/infrastructure/clients/dto/pole-emploi.dto'
import { PoleEmploiClient } from 'src/infrastructure/clients/pole-emploi-client'
import { ReferentielRomeCentreInteretSqlModel } from 'src/infrastructure/sequelize/models/referentiel-rome-centre-interet.sql-model'
import { ReferentielRomeFicheMetierCentreInteretSqlModel } from 'src/infrastructure/sequelize/models/referentiel-rome-fiche-metier-centre-interet.sql-model'
import { ReferentielRomeFicheMetierSqlModel } from 'src/infrastructure/sequelize/models/referentiel-rome-fiche-metier.sql-model'
import { DateService } from 'src/utils/date-service'
import { uneDatetime } from 'test/fixtures/date.fixture'
import {
  unCentreInteretRomeDto,
  uneFicheMetierRomeDto
} from 'test/fixtures/sql-models/referentiel-rome.sql-model'
import { createSandbox, expect, StubbedClass, stubClass } from 'test/utils'
import { getDatabase } from 'test/utils/database-for-testing'

describe('MajReferentielRomeFichesMetierJobHandler', () => {
  let handler: MajReferentielRomeFichesMetierJobHandler
  let poleEmploiClient: StubbedClass<PoleEmploiClient>
  let dateService: StubbedClass<DateService>
  let planificateurRepository: StubbedType<Planificateur.Repository>
  let codesCentresInteretRequis: string[]

  const maintenant = uneDatetime()
  const centreNature = {
    principal: true,
    centreInteret: { code: '9', libelle: "J'aime être au contact de la nature" }
  }
  const centreActivitePhysique = {
    principal: false,
    centreInteret: { code: '13', libelle: "J'aime l'activité physique" }
  }

  beforeEach(async () => {
    await getDatabase().cleanPG()
    const sandbox = createSandbox()
    poleEmploiClient = stubClass(PoleEmploiClient)
    dateService = stubClass(DateService)
    planificateurRepository = stubInterface<Planificateur.Repository>(sandbox)
    codesCentresInteretRequis = []

    dateService.now.returns(maintenant)
    dateService.nowJs.returns(maintenant.toJSDate())
    dateService.attendre.resolves()
    planificateurRepository.chaineDeLotsEnCours.resolves(false)
    poleEmploiClient.getFicheMetierRome.callsFake(async code =>
      success(uneFicheDto(code))
    )

    handler = new MajReferentielRomeFichesMetierJobHandler(
      stubInterface<SuiviJob.Service>(sandbox),
      dateService,
      planificateurRepository,
      poleEmploiClient,
      getDatabase().sequelize,
      codesCentresInteretRequis
    )
  })

  function uneFicheDto(
    code: string,
    args: Partial<FicheMetierRomeDto> = {}
  ): FicheMetierRomeDto {
    return {
      code,
      libelle: `Métier ${code}`,
      definition: `Définition ${code}`,
      accesEmploi: `Accès ${code}`,
      riasecMajeur: 'R',
      obsolete: false,
      centresInteretsLies: [centreNature, centreActivitePhysique],
      contextesTravail: [
        { categorie: 'CONDITIONS_TRAVAIL', libelle: 'En extérieur' }
      ],
      ...args
    }
  }

  function desCodes(nombre: number): string[] {
    return Array.from(
      { length: nombre },
      (_, index) => `A${String(index + 1).padStart(4, '0')}`
    )
  }

  function fournirLaListe(codes: string[]): void {
    poleEmploiClient.getCodesMetiersRome.resolves(success(codes))
  }

  function unJob(): Planificateur.Job<Planificateur.JobMajReferentielRomeFichesMetier> {
    return {
      dateExecution: maintenant.toJSDate(),
      type: Planificateur.JobType.MAJ_REFERENTIEL_ROME_FICHES_METIER
    }
  }

  async function lancerLImport(): Promise<SuiviJob[]> {
    const suivis: SuiviJob[] = []
    let suivi = await handler.handle(unJob())
    suivis.push(suivi)
    while (suivi.intermediaire) {
      const jobSuivant = planificateurRepository.ajouterJob.lastCall
        .args[0] as unknown as Planificateur.Job<Planificateur.JobMajReferentielRomeFichesMetier>
      suivi = await handler.handle(jobSuivant)
      suivis.push(suivi)
    }
    return suivis
  }

  async function creerFicheEnBase(
    args: Parameters<typeof uneFicheMetierRomeDto>[0] = {},
    centres: Array<{ code: string; principal: boolean }> = []
  ): Promise<void> {
    const fiche = uneFicheMetierRomeDto(args)
    await ReferentielRomeFicheMetierSqlModel.create(fiche)
    for (const centre of centres) {
      await ReferentielRomeCentreInteretSqlModel.findOrCreate({
        where: { code: centre.code },
        defaults: unCentreInteretRomeDto({ code: centre.code })
      })
      await ReferentielRomeFicheMetierCentreInteretSqlModel.create({
        codeRome: fiche.codeRome,
        codeCentreInteret: centre.code,
        principal: centre.principal
      })
    }
  }

  async function lireLesLiens(
    codeRome: string
  ): Promise<Array<{ codeCentreInteret: string; principal: boolean }>> {
    const liens = await ReferentielRomeFicheMetierCentreInteretSqlModel.findAll(
      { where: { codeRome }, order: [['codeCentreInteret', 'ASC']] }
    )
    return liens.map(lien => ({
      codeCentreInteret: lien.codeCentreInteret,
      principal: lien.principal
    }))
  }

  describe('import des fiches', () => {
    it("crée les fiches, les centres d'intérêt et les liens, et compte ce qui est importé", async () => {
      // Given
      fournirLaListe(['A1101', 'A1102', 'A1103'])
      poleEmploiClient.getFicheMetierRome.withArgs('A1102').resolves(
        success(
          uneFicheDto('A1102', {
            centresInteretsLies: [centreActivitePhysique]
          })
        )
      )
      poleEmploiClient.getFicheMetierRome
        .withArgs('A1103')
        .resolves(success(uneFicheDto('A1103', { centresInteretsLies: [] })))

      // When
      const [suivi] = await lancerLImport()

      // Then
      expect(suivi.succes).to.be.true()
      expect(suivi.resultat).to.deep.equal({
        nbTraites: 3,
        nbEchecs: 0,
        nbFichesEnEchec: 0,
        nbEtapesEnEchec: 0,
        nbIntrouvables: 0,
        nbRelancees: 0,
        nbObsoletes: 0,
        nbLiens: 3,
        nbSansPrincipal: 2,
        nbDesactivees: 0,
        nbCentresInteretManquants: 0,
        termine: true
      })
      const fiches = await ReferentielRomeFicheMetierSqlModel.findAll({
        order: [['codeRome', 'ASC']]
      })
      expect(fiches.map(fiche => fiche.codeRome)).to.deep.equal([
        'A1101',
        'A1102',
        'A1103'
      ])
      expect(fiches[0]).to.deep.include({
        libelle: 'Métier A1101',
        definition: 'Définition A1101',
        accesEmploi: 'Accès A1101',
        riasecMajeur: 'R',
        obsolete: false,
        active: true
      })
      expect(fiches[0].contextesTravail).to.deep.equal([
        { categorie: 'CONDITIONS_TRAVAIL', libelle: 'En extérieur' }
      ])
      expect(fiches[0].dateMaj).to.deep.equal(maintenant.toJSDate())
      const centres = await ReferentielRomeCentreInteretSqlModel.findAll({
        order: [['code', 'ASC']]
      })
      expect(centres.map(centre => centre.code)).to.deep.equal(['13', '9'])
      expect(await lireLesLiens('A1101')).to.deep.equal([
        { codeCentreInteret: '13', principal: false },
        { codeCentreInteret: '9', principal: true }
      ])
      expect(await lireLesLiens('A1103')).to.deep.equal([])
    })

    it('enchaîne les lots de 100 en reprenant après le dernier code traité', async () => {
      // Given
      const codes = desCodes(2 * TAILLE_LOT_IMPORT_FICHES_ROME + 5)
      fournirLaListe([...codes].reverse())

      // When
      const suivis = await lancerLImport()

      // Then
      expect(suivis).to.have.length(3)
      expect(suivis.map(suivi => suivi.intermediaire)).to.deep.equal([
        true,
        true,
        false
      ])
      const contenusPlanifies = planificateurRepository.ajouterJob
        .getCalls()
        .map(appel => (appel.args[0] as Planificateur.Job<unknown>).contenu)
      expect(contenusPlanifies).to.have.length(2)
      expect(contenusPlanifies[0]).to.deep.include({ apresId: codes[99] })
      expect(contenusPlanifies[1]).to.deep.include({ apresId: codes[199] })
      expect(poleEmploiClient.getFicheMetierRome).to.have.callCount(205)
      expect(await ReferentielRomeFicheMetierSqlModel.count()).to.equal(205)
      expect(suivis[2].succes).to.be.true()
      expect(suivis[2].resultat).to.deep.include({
        nbTraites: 205,
        nbEchecs: 0,
        termine: true
      })
    })

    it('donne les mêmes lignes et les mêmes comptes à deux passages identiques', async () => {
      // Given
      fournirLaListe(['A1101', 'A1102'])

      // When
      const [premierSuivi] = await lancerLImport()
      const lignesApresLePremier = await lireToutesLesLignes()
      const [secondSuivi] = await lancerLImport()
      const lignesApresLeSecond = await lireToutesLesLignes()

      // Then
      expect(secondSuivi.resultat).to.deep.equal(premierSuivi.resultat)
      expect(lignesApresLeSecond).to.deep.equal(lignesApresLePremier)
    })

    it('met à jour une fiche modifiée et remplace ses liens', async () => {
      // Given
      await creerFicheEnBase({ codeRome: 'A1101', libelle: 'Ancien libellé' }, [
        { code: '9', principal: true },
        { code: '13', principal: false }
      ])
      fournirLaListe(['A1101'])
      poleEmploiClient.getFicheMetierRome.withArgs('A1101').resolves(
        success(
          uneFicheDto('A1101', {
            libelle: 'Nouveau libellé',
            centresInteretsLies: [{ ...centreNature, principal: false }]
          })
        )
      )

      // When
      await lancerLImport()

      // Then
      const fiche = await ReferentielRomeFicheMetierSqlModel.findByPk('A1101')
      expect(fiche?.libelle).to.equal('Nouveau libellé')
      expect(fiche?.dateMaj).to.deep.equal(maintenant.toJSDate())
      expect(await lireLesLiens('A1101')).to.deep.equal([
        { codeCentreInteret: '9', principal: false }
      ])
    })

    it("importe une fiche obsolète sans l'activer", async () => {
      // Given
      fournirLaListe(['A1101', 'A1102'])
      poleEmploiClient.getFicheMetierRome
        .withArgs('A1102')
        .resolves(success(uneFicheDto('A1102', { obsolete: true })))

      // When
      const [suivi] = await lancerLImport()

      // Then
      const fiche = await ReferentielRomeFicheMetierSqlModel.findByPk('A1102')
      expect(fiche?.obsolete).to.be.true()
      expect(fiche?.active).to.be.false()
      expect(suivi.resultat).to.deep.include({ nbTraites: 2, nbObsoletes: 1 })
      expect(suivi.succes).to.be.true()
    })

    it('laisse telle quelle une fiche de la liste qui répond 404', async () => {
      // Given
      await creerFicheEnBase({ codeRome: 'A1101', libelle: 'Ancien libellé' }, [
        { code: '9', principal: true }
      ])
      fournirLaListe(['A1101', 'A1102'])
      poleEmploiClient.getFicheMetierRome
        .withArgs('A1101')
        .resolves(failure(new NonTrouveError('FicheMetierRome', 'A1101')))

      // When
      const [suivi] = await lancerLImport()

      // Then
      expect(suivi.succes).to.be.true()
      expect(suivi.resultat).to.deep.include({
        nbTraites: 1,
        nbIntrouvables: 1,
        nbDesactivees: 0,
        nbEchecs: 0,
        nbRelancees: 0
      })
      expect(poleEmploiClient.getFicheMetierRome).to.have.callCount(2)
      const fiche = await ReferentielRomeFicheMetierSqlModel.findByPk('A1101')
      expect(fiche?.libelle).to.equal('Ancien libellé')
      expect(fiche?.active).to.be.true()
      expect(await lireLesLiens('A1101')).to.deep.equal([
        { codeCentreInteret: '9', principal: true }
      ])
      expect(
        await ReferentielRomeFicheMetierSqlModel.findByPk('A1102')
      ).not.to.be.null()
    })

    async function lireToutesLesLignes(): Promise<unknown> {
      const [fiches, centres, liens] = await Promise.all([
        ReferentielRomeFicheMetierSqlModel.findAll({
          order: [['codeRome', 'ASC']],
          raw: true
        }),
        ReferentielRomeCentreInteretSqlModel.findAll({
          order: [['code', 'ASC']],
          raw: true
        }),
        ReferentielRomeFicheMetierCentreInteretSqlModel.findAll({
          order: [
            ['codeRome', 'ASC'],
            ['codeCentreInteret', 'ASC']
          ],
          raw: true
        })
      ])
      return { fiches, centres, liens }
    }
  })

  describe('échecs de récupération', () => {
    it('réussit une fiche en erreur serveur à la relance', async () => {
      // Given
      fournirLaListe(['A1101', 'A1102'])
      poleEmploiClient.getFicheMetierRome
        .withArgs('A1101')
        .onFirstCall()
        .rejects(new Error('500'))
        .onSecondCall()
        .resolves(success(uneFicheDto('A1101')))

      // When
      const [suivi] = await lancerLImport()

      // Then
      expect(suivi.succes).to.be.true()
      expect(suivi.resultat).to.deep.include({
        nbTraites: 2,
        nbRelancees: 1,
        nbEchecs: 0
      })
      expect(poleEmploiClient.getFicheMetierRome).to.have.callCount(3)
      expect(await ReferentielRomeFicheMetierSqlModel.count()).to.equal(2)
    })

    it('laisse telle quelle une fiche en erreur après la relance et écrit les autres', async () => {
      // Given
      await creerFicheEnBase({ codeRome: 'A1101', libelle: 'Ancien libellé' }, [
        { code: '9', principal: true }
      ])
      fournirLaListe(['A1101', 'A1102'])
      poleEmploiClient.getFicheMetierRome
        .withArgs('A1101')
        .rejects(new Error('500'))

      // When
      const [suivi] = await lancerLImport()

      // Then
      expect(suivi.succes).to.be.false()
      expect(suivi.nbErreurs).to.equal(1)
      expect(suivi.resultat).to.deep.include({
        nbTraites: 1,
        nbRelancees: 1,
        nbEchecs: 1,
        nbFichesEnEchec: 1,
        nbEtapesEnEchec: 0
      })
      expect(poleEmploiClient.getFicheMetierRome).to.have.callCount(3)
      const ancienne =
        await ReferentielRomeFicheMetierSqlModel.findByPk('A1101')
      expect(ancienne?.libelle).to.equal('Ancien libellé')
      expect(ancienne?.active).to.be.true()
      expect(await lireLesLiens('A1101')).to.deep.equal([
        { codeCentreInteret: '9', principal: true }
      ])
      expect(
        (await ReferentielRomeFicheMetierSqlModel.findByPk('A1102'))?.libelle
      ).to.equal('Métier A1102')
    })

    it("compte comme échec une fiche refusée par l'API autrement que par un 404", async () => {
      // Given
      fournirLaListe(['A1101'])
      poleEmploiClient.getFicheMetierRome.resolves(
        failure(new ErreurHttp('Forbidden', 403))
      )

      // When
      const [suivi] = await lancerLImport()

      // Then
      expect(suivi.succes).to.be.false()
      expect(suivi.resultat).to.deep.include({
        nbEchecs: 1,
        nbRelancees: 1,
        nbIntrouvables: 0
      })
    })

    it('annule tout le lot quand son écriture échoue et compte ses fiches en échec', async () => {
      // Given
      await creerFicheEnBase({ codeRome: 'A1101', libelle: 'Ancien libellé' }, [
        { code: '9', principal: true }
      ])
      fournirLaListe(['A1101', 'A1102'])
      const sandbox = createSandbox()
      sandbox
        .stub(ReferentielRomeFicheMetierCentreInteretSqlModel, 'bulkCreate')
        .rejects(new Error('écriture impossible'))

      // When
      const [suivi] = await lancerLImport().finally(() => sandbox.restore())

      // Then
      expect(suivi.succes).to.be.false()
      expect(suivi.resultat).to.deep.include({
        nbTraites: 0,
        nbEchecs: 2,
        nbFichesEnEchec: 2
      })
      const ancienne =
        await ReferentielRomeFicheMetierSqlModel.findByPk('A1101')
      expect(ancienne?.libelle).to.equal('Ancien libellé')
      expect(await lireLesLiens('A1101')).to.deep.equal([
        { codeCentreInteret: '9', principal: true }
      ])
      expect(
        await ReferentielRomeFicheMetierSqlModel.findByPk('A1102')
      ).to.be.null()
      expect(await ReferentielRomeCentreInteretSqlModel.count()).to.equal(1)
    })

    it('échoue sans rien écrire ni replanifier quand la liste est en échec', async () => {
      // Given
      poleEmploiClient.getCodesMetiersRome.resolves(
        failure(new ErreurHttp('Erreur API', 500))
      )

      // When
      const [suivi] = await lancerLImport()

      // Then
      expect(suivi.succes).to.be.false()
      expect(planificateurRepository.ajouterJob).not.to.have.been.called()
      expect(poleEmploiClient.getFicheMetierRome).not.to.have.been.called()
      expect(await ReferentielRomeFicheMetierSqlModel.count()).to.equal(0)
    })
  })

  describe('dernier lot', () => {
    it("rappelle une fiche active absente de la liste et la garde active quand l'API la renvoie", async () => {
      // Given
      await creerFicheEnBase({ codeRome: 'Z9999', libelle: 'Ancien libellé' })
      fournirLaListe(['A1101'])

      // When
      const [suivi] = await lancerLImport()

      // Then
      expect(poleEmploiClient.getFicheMetierRome).to.have.been.calledWith(
        'Z9999'
      )
      expect(suivi.succes).to.be.true()
      expect(suivi.resultat).to.deep.include({ nbTraites: 2, nbDesactivees: 0 })
      const absente = await ReferentielRomeFicheMetierSqlModel.findByPk('Z9999')
      expect(absente?.active).to.be.true()
      expect(absente?.libelle).to.equal('Métier Z9999')
    })

    it("désactive une fiche absente de la liste seulement quand l'API répond 404", async () => {
      // Given
      await creerFicheEnBase({ codeRome: 'Z9999' }, [
        { code: '9', principal: true }
      ])
      fournirLaListe(['A1101'])
      poleEmploiClient.getFicheMetierRome
        .withArgs('Z9999')
        .resolves(failure(new NonTrouveError('FicheMetierRome', 'Z9999')))

      // When
      const [suivi] = await lancerLImport()

      // Then
      expect(suivi.resultat).to.deep.include({ nbDesactivees: 1 })
      const absente = await ReferentielRomeFicheMetierSqlModel.findByPk('Z9999')
      expect(absente?.active).to.be.false()
      expect(await lireLesLiens('Z9999')).to.have.length(1)
    })

    it('ne désactive pas une fiche absente qui répond 404 quand la liste ne peut être relue', async () => {
      // Given
      await creerFicheEnBase({ codeRome: 'Z9999' })
      poleEmploiClient.getCodesMetiersRome
        .onFirstCall()
        .resolves(success(['A1101']))
        .onSecondCall()
        .resolves(failure(new ErreurHttp('Erreur API', 500)))
      poleEmploiClient.getFicheMetierRome
        .withArgs('Z9999')
        .resolves(failure(new NonTrouveError('FicheMetierRome', 'Z9999')))

      // When
      const [suivi] = await lancerLImport()

      // Then
      expect(suivi.succes).to.be.false()
      expect(suivi.resultat).to.deep.include({
        nbDesactivees: 0,
        nbFichesEnEchec: 0,
        nbEtapesEnEchec: 1
      })
      expect(
        (await ReferentielRomeFicheMetierSqlModel.findByPk('Z9999'))?.active
      ).to.be.true()
    })

    it('ne désactive aucune fiche quand la liste est incomplète', async () => {
      // Given
      await creerFicheEnBase({ codeRome: 'A0001' })
      await creerFicheEnBase({ codeRome: 'A0002' })
      await creerFicheEnBase({ codeRome: 'A0003' })
      fournirLaListe(['A0001'])

      // When
      const [suivi] = await lancerLImport()

      // Then
      expect(poleEmploiClient.getFicheMetierRome).to.have.callCount(3)
      expect(suivi.resultat).to.deep.include({ nbTraites: 3, nbDesactivees: 0 })
      expect(
        await ReferentielRomeFicheMetierSqlModel.count({
          where: { active: true }
        })
      ).to.equal(3)
    })

    it('ne désactive aucune fiche quand la liste est vide', async () => {
      // Given
      await creerFicheEnBase({ codeRome: 'A1101' })
      fournirLaListe([])

      // When
      const [suivi] = await lancerLImport()

      // Then
      expect(suivi.succes).to.be.true()
      expect(
        (await ReferentielRomeFicheMetierSqlModel.findByPk('A1101'))?.active
      ).to.be.true()
    })

    it('exécute le contrôle final quand le total est un multiple de la taille de lot', async () => {
      // Given
      codesCentresInteretRequis.push('99')
      fournirLaListe(desCodes(TAILLE_LOT_IMPORT_FICHES_ROME))

      // When
      const suivis = await lancerLImport()

      // Then
      expect(suivis).to.have.length(2)
      expect(suivis[0].intermediaire).to.be.true()
      expect(suivis[1].resultat).to.deep.include({
        nbTraites: TAILLE_LOT_IMPORT_FICHES_ROME,
        nbCentresInteretManquants: 1,
        termine: true
      })
    })

    describe("contrôle des centres d'intérêt requis", () => {
      it('réussit quand chaque code requis est cité par une fiche active', async () => {
        // Given
        codesCentresInteretRequis.push('9', '13')
        fournirLaListe(['A1101'])

        // When
        const [suivi] = await lancerLImport()

        // Then
        expect(suivi.succes).to.be.true()
        expect(suivi.resultat).to.deep.include({
          nbEchecs: 0,
          nbCentresInteretManquants: 0
        })
      })

      it("fait échouer le bilan sans empêcher l'écriture quand un code requis est absent", async () => {
        // Given
        codesCentresInteretRequis.push('9', '99')
        fournirLaListe(['A1101'])

        // When
        const [suivi] = await lancerLImport()

        // Then
        expect(suivi.succes).to.be.false()
        expect(suivi.resultat).to.deep.include({
          nbTraites: 1,
          nbEchecs: 1,
          nbFichesEnEchec: 0,
          nbEtapesEnEchec: 1,
          nbCentresInteretManquants: 1
        })
        expect(await ReferentielRomeFicheMetierSqlModel.count()).to.equal(1)
      })

      it('ne compte pas les fiches inactives', async () => {
        // Given
        codesCentresInteretRequis.push('9')
        fournirLaListe(['A1101'])
        poleEmploiClient.getFicheMetierRome
          .withArgs('A1101')
          .resolves(success(uneFicheDto('A1101', { obsolete: true })))

        // When
        const [suivi] = await lancerLImport()

        // Then
        expect(suivi.succes).to.be.false()
        expect(suivi.resultat).to.deep.include({
          nbCentresInteretManquants: 1
        })
      })
    })
  })

  describe('exécution', () => {
    it('fait une pause après chaque appel unitaire', async () => {
      // Given
      const evenements: string[] = []
      fournirLaListe(['A1101', 'A1102', 'A1103'])
      poleEmploiClient.getFicheMetierRome.callsFake(async code => {
        evenements.push('appel')
        return success(uneFicheDto(code))
      })
      dateService.attendre.callsFake(async ms => {
        evenements.push(`pause ${ms}`)
      })

      // When
      await lancerLImport()

      // Then
      expect(PAUSE_ENTRE_APPELS_FICHES_ROME_MS).to.equal(125)
      expect(evenements).to.deep.equal([
        'appel',
        'pause 125',
        'appel',
        'pause 125',
        'appel',
        'pause 125'
      ])
    })

    it("poursuit un lot d'une chaîne engagée même quand une chaîne est en cours", async () => {
      // Given
      planificateurRepository.chaineDeLotsEnCours.resolves(true)
      fournirLaListe(['A1101', 'A1102'])

      // When
      const suivi = await handler.handle({
        ...unJob(),
        contenu: { apresId: 'A1101' }
      })

      // Then
      expect(suivi.resultat).to.deep.include({ nbTraites: 1, termine: true })
      expect(poleEmploiClient.getFicheMetierRome).to.have.been.calledOnceWith(
        'A1102'
      )
    })

    it('ne démarre pas une seconde chaîne quand une est déjà en cours', async () => {
      // Given
      planificateurRepository.chaineDeLotsEnCours.resolves(true)

      // When
      const suivi = await handler.handle(unJob())

      // Then
      expect(suivi.succes).to.be.true()
      expect(suivi.resultat).to.deep.equal({ chaineDejaEnCours: true })
      expect(poleEmploiClient.getCodesMetiersRome).not.to.have.been.called()
    })
  })
})
