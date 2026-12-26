import { DateTime } from 'luxon'
import { GetEvenementsEnConflitQueryGetter } from 'src/application/queries/query-getters/get-evenements-en-conflit.query.getter.db'
import { TypeEvenementEnConflit } from 'src/application/queries/query-models/evenement-en-conflit.query-model'
import { ErreurHttp } from 'src/building-blocks/types/domain-error'
import { failure, success } from 'src/building-blocks/types/result'
import { Authentification } from 'src/domain/authentification'
import { CodeTypeRendezVous } from 'src/domain/rendez-vous/rendez-vous'
import {
  MILO_INSCRIT,
  MILO_REFUS_JEUNE,
  SessionParDossierJeuneDto
} from 'src/infrastructure/clients/dto/milo.dto'
import { MiloClient } from 'src/infrastructure/clients/milo/milo-client'
import { ConseillerSqlModel } from 'src/infrastructure/sequelize/models/conseiller.sql-model'
import { JeuneSqlModel } from 'src/infrastructure/sequelize/models/jeune.sql-model'
import { RendezVousJeuneAssociationSqlModel } from 'src/infrastructure/sequelize/models/rendez-vous-jeune-association.sql-model'
import { RendezVousSqlModel } from 'src/infrastructure/sequelize/models/rendez-vous.sql-model'
import { StructureMiloSqlModel } from 'src/infrastructure/sequelize/models/structure-milo.sql-model'
import { DateService } from 'src/utils/date-service'
import { uneOffreDto, uneSessionDto } from 'test/fixtures/milo-dto.fixture'
import { unConseillerDto } from 'test/fixtures/sql-models/conseiller.sql-model'
import { unJeuneDto } from 'test/fixtures/sql-models/jeune.sql-model'
import { unRendezVousDto } from 'test/fixtures/sql-models/rendez-vous.sql-model'
import { uneStructureMiloDto } from 'test/fixtures/sql-models/structureMilo.sql-model'
import { expect, StubbedClass, stubClass } from 'test/utils'
import { getDatabase } from 'test/utils/database-for-testing'

describe('GetEvenementsEnConflitQueryGetter', () => {
  const idEvenementExclu = '0f7cd5b4-cb2b-4c55-8c1e-1b5b9bd6c1a1'
  const jeuneMiloDto = unJeuneDto({
    id: 'jeune-milo',
    idPartenaire: 'id-dossier',
    idStructureMilo: 'id-structure'
  })
  const jeuneSansDossierDto = unJeuneDto({
    id: 'jeune-sans-dossier',
    idPartenaire: null
  })
  // 9h à Paris
  const debut = DateTime.fromISO('2026-07-17T07:00:00Z')
  const recherche = {
    idsJeunes: [jeuneMiloDto.id, jeuneSansDossierDto.id],
    debut,
    idEvenementExclu,
    typeUtilisateur: Authentification.Type.CONSEILLER as const,
    tokenMilo: 'token-milo'
  }

  let miloClient: StubbedClass<MiloClient>
  let getter: GetEvenementsEnConflitQueryGetter

  beforeEach(async () => {
    await getDatabase().cleanPG()
    await ConseillerSqlModel.creer(unConseillerDto())
    await StructureMiloSqlModel.create(
      uneStructureMiloDto({ id: 'id-structure', timezone: 'Europe/Paris' })
    )
    await JeuneSqlModel.creer(jeuneMiloDto)
    await JeuneSqlModel.creer(jeuneSansDossierDto)

    miloClient = stubClass(MiloClient)
    miloClient.getSessionsParDossierJeunePourConseiller.resolves(success([]))
    miloClient.getSessionsParDossierJeune.resolves(success([]))
    const dateService = stubClass(DateService)
    dateService.now.returns(DateTime.fromISO('2026-07-10T10:00:00Z'))
    getter = new GetEvenementsEnConflitQueryGetter(miloClient, dateService)
  })

  async function creerRendezVous(
    idJeune: string,
    rendezVous: Parameters<typeof unRendezVousDto>[0]
  ): Promise<string> {
    const dto = unRendezVousDto(rendezVous)
    await RendezVousSqlModel.create(dto)
    await RendezVousJeuneAssociationSqlModel.create({
      idJeune,
      idRendezVous: dto.id
    })
    return dto.id
  }

  function uneSessionDuJeune(
    id: number,
    dateHeureDebut: string,
    statut = MILO_INSCRIT
  ): SessionParDossierJeuneDto {
    return {
      session: {
        ...uneSessionDto,
        id,
        nom: `Session ${id}`,
        dateHeureDebut,
        dateHeureFin: '2026-07-17 12:00:00'
      },
      offre: uneOffreDto,
      sessionInstance: { statut }
    }
  }

  describe('rendez-vous', () => {
    it('renvoie, par jeune, les rendez-vous qui commencent à la même heure', async () => {
      // Given
      const idRendezVous = await creerRendezVous(jeuneSansDossierDto.id, {
        titre: 'Entretien',
        date: new Date('2026-07-17T07:00:00Z'),
        duree: 60
      })
      const idAnimationCollective = await creerRendezVous(jeuneMiloDto.id, {
        titre: 'Info coll',
        type: CodeTypeRendezVous.INFORMATION_COLLECTIVE,
        date: new Date('2026-07-17T07:00:30Z'),
        duree: 120
      })

      // When
      const conflits = await getter.handle(recherche)

      // Then
      expect(Object.fromEntries(conflits)).to.deep.equal({
        [jeuneSansDossierDto.id]: [
          {
            id: idRendezVous,
            titre: 'Entretien',
            type: TypeEvenementEnConflit.RENDEZ_VOUS,
            dateHeureDebut: '2026-07-17T07:00:00.000Z',
            dateHeureFin: '2026-07-17T08:00:00.000Z'
          }
        ],
        [jeuneMiloDto.id]: [
          {
            id: idAnimationCollective,
            titre: 'Info coll',
            type: TypeEvenementEnConflit.ANIMATION_COLLECTIVE,
            dateHeureDebut: '2026-07-17T07:00:30.000Z',
            dateHeureFin: '2026-07-17T09:00:30.000Z'
          }
        ]
      })
    })

    it('ignore les rendez-vous à une autre heure de début, annulés ou exclus', async () => {
      // Given
      await creerRendezVous(jeuneMiloDto.id, {
        date: new Date('2026-07-17T06:30:00Z'),
        duree: 120
      })
      await creerRendezVous(jeuneMiloDto.id, {
        date: new Date('2026-07-17T07:00:00Z'),
        annule: true
      })
      await creerRendezVous(jeuneMiloDto.id, {
        id: idEvenementExclu,
        date: new Date('2026-07-17T07:00:00Z')
      })

      // When
      const conflits = await getter.handle(recherche)

      // Then
      expect(conflits.size).to.equal(0)
    })

    it('prend le libellé du type quand le rendez-vous n’a pas de titre', async () => {
      // Given
      await creerRendezVous(jeuneMiloDto.id, {
        titre: '',
        type: CodeTypeRendezVous.ENTRETIEN_INDIVIDUEL_CONSEILLER,
        date: new Date('2026-07-17T07:00:00Z')
      })

      // When
      const conflits = await getter.handle(recherche)

      // Then
      expect(conflits.get(jeuneMiloDto.id)![0].titre).to.equal(
        'Entretien individuel'
      )
    })
  })

  describe('sessions i-milo', () => {
    it('renvoie les sessions inscrites qui commencent à la même heure', async () => {
      // Given
      miloClient.getSessionsParDossierJeunePourConseiller.resolves(
        success([
          uneSessionDuJeune(1, '2026-07-17 09:00:00'),
          uneSessionDuJeune(2, '2026-07-17 09:00:00', MILO_REFUS_JEUNE),
          uneSessionDuJeune(3, '2026-07-17 09:30:00'),
          uneSessionDuJeune(4, '2026-07-17 08:00:00')
        ])
      )

      // When
      const conflits = await getter.handle(recherche)

      // Then
      expect(Object.fromEntries(conflits)).to.deep.equal({
        [jeuneMiloDto.id]: [
          {
            id: '1',
            titre: 'Session 1',
            type: TypeEvenementEnConflit.SESSION_MILO,
            dateHeureDebut: '2026-07-17T07:00:00.000Z',
            dateHeureFin: '2026-07-17T10:00:00.000Z'
          }
        ]
      })
    })

    it('interroge i-milo sur le jour, dans le fuseau de la structure du jeune', async () => {
      // When
      await getter.handle(recherche)

      // Then
      expect(
        miloClient.getSessionsParDossierJeunePourConseiller
      ).to.have.been.calledOnce()
      const [token, idDossier, periode] =
        miloClient.getSessionsParDossierJeunePourConseiller.firstCall.args
      expect(token).to.equal('token-milo')
      expect(idDossier).to.equal('id-dossier')
      expect(periode!.debut!.toISODate()).to.equal('2026-07-17')
      expect(periode!.debut!.zoneName).to.equal('Europe/Paris')
    })

    it('utilise l’accès i-milo du jeune quand c’est lui qui s’inscrit', async () => {
      // When
      await getter.handle({
        ...recherche,
        typeUtilisateur: Authentification.Type.JEUNE
      })

      // Then
      expect(miloClient.getSessionsParDossierJeune).to.have.been.calledOnce()
      expect(
        miloClient.getSessionsParDossierJeunePourConseiller
      ).not.to.have.been.called()
    })

    it('ignore la session exclue', async () => {
      // Given
      miloClient.getSessionsParDossierJeunePourConseiller.resolves(
        success([uneSessionDuJeune(1, '2026-07-17 09:00:00')])
      )

      // When
      const conflits = await getter.handle({
        ...recherche,
        idEvenementExclu: '1'
      })

      // Then
      expect(conflits.size).to.equal(0)
    })

    it('vérifie quand même les rendez-vous quand i-milo est indisponible', async () => {
      // Given
      miloClient.getSessionsParDossierJeunePourConseiller.resolves(
        failure(new ErreurHttp('i-milo indisponible', 503))
      )
      const idRendezVous = await creerRendezVous(jeuneMiloDto.id, {
        date: new Date('2026-07-17T07:00:00Z')
      })

      // When
      const conflits = await getter.handle(recherche)

      // Then
      expect(conflits.get(jeuneMiloDto.id)!.map(({ id }) => id)).to.deep.equal([
        idRendezVous
      ])
    })

    it('ne plante pas quand l’appel à i-milo lève une exception', async () => {
      // Given
      miloClient.getSessionsParDossierJeunePourConseiller.rejects(
        new Error('timeout')
      )

      // When
      const conflits = await getter.handle(recherche)

      // Then
      expect(conflits.size).to.equal(0)
    })
  })
})
