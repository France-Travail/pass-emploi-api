import { UnauthorizedException } from '@nestjs/common'
import {
  ConseillerInactifError,
  NonTrouveError
} from 'src/building-blocks/types/domain-error'
import {
  Failure,
  isFailure,
  isSuccess,
  Success
} from 'src/building-blocks/types/result'
import { JeuneInviteSqlModel } from 'src/infrastructure/sequelize/models/jeune-invite.sql-model'
import { JeuneSqlModel } from 'src/infrastructure/sequelize/models/jeune.sql-model'
import { SuperviseurSqlModel } from 'src/infrastructure/sequelize/models/superviseur.sql-model'
import { uneDate, uneDatetime } from 'test/fixtures/date.fixture'
import { unJeuneInviteDto } from 'test/fixtures/sql-models/jeune-invite.sql-model'
import { unJeuneDto } from 'test/fixtures/sql-models/jeune.sql-model'
import { Authentification } from '../../../src/domain/authentification'
import { Core } from '../../../src/domain/core'
import { OidcClient } from 'src/infrastructure/clients/oidc-client.db'
import { AuthentificationSqlOidcRepository } from '../../../src/infrastructure/repositories/authentification-sql.repository.db'
import { ConseillerSqlModel } from '../../../src/infrastructure/sequelize/models/conseiller.sql-model'
import {
  unUtilisateurConseiller,
  unUtilisateurJeune
} from '../../fixtures/authentification.fixture'
import { unConseillerDto } from '../../fixtures/sql-models/conseiller.sql-model'
import { expect, StubbedClass, stubClass } from '../../utils'
import { getDatabase } from '../../utils/database-for-testing'
import { Profil, TOUT_INVITE, TOUT_MILO } from '../../../src/domain/profil'
import {
  unProfilFT,
  unProfilInvite,
  unProfilMilo
} from '../../fixtures/profil.fixture'

describe('AuthentificationSqlRepository', () => {
  let repository: AuthentificationSqlOidcRepository
  let oidcClient: StubbedClass<OidcClient>

  beforeEach(async () => {
    await getDatabase().cleanPG()
    oidcClient = stubClass(OidcClient)
    repository = new AuthentificationSqlOidcRepository(oidcClient)
  })

  describe('getConseiller', () => {
    const conseillerDtoMilo = unConseillerDto({
      idAuthentification: 'id-authentification-conseiller',
      structure: Core.Structure.MILO
    })
    const conseillerDtoPE = unConseillerDto({
      id: 'pe',
      idAuthentification: 'id-authentification-conseiller-pe',
      structure: Core.Structure.POLE_EMPLOI,
      email: 'nils.tavernier@pole-emploi.fr'
    })

    beforeEach(async () => {
      // Given
      await ConseillerSqlModel.creer(conseillerDtoMilo)
      await ConseillerSqlModel.creer(conseillerDtoPE)
    })
    describe("quand c'est un conseiller non inscrit dans les superviseurs", () => {
      it("retourne l'utilisateur quand il existe sans roles quand c'est un non MILO", async () => {
        // When
        const utilisateur = await repository.getConseiller(
          conseillerDtoPE.idAuthentification
        )

        // Then
        expect(utilisateur).to.deep.equal(
          unUtilisateurConseiller({
            id: conseillerDtoPE.id,
            email: conseillerDtoPE.email!,
            idAuthentification: conseillerDtoPE.idAuthentification,
            profil: unProfilFT()
          })
        )
      })
      it("retourne l'utilisateur quand il existe avec role SUPERVISEUR quand c'est un MILO", async () => {
        // When
        const utilisateur = await repository.getConseiller(
          conseillerDtoMilo.idAuthentification
        )

        // Then
        expect(utilisateur).to.deep.equal(
          unUtilisateurConseiller({
            profil: unProfilMilo(),
            roles: [Authentification.Role.SUPERVISEUR]
          })
        )
      })

      it("retourne undefined quand il n'existe pas", async () => {
        // When
        const utilisateur = await repository.getConseiller('id-auth-inconnu')

        // Then
        expect(utilisateur).to.deep.equal(undefined)
      })
    })

    describe("quand c'est un conseiller superviseur dans une seule structure de la même structure de référence", () => {
      it("retourne l'utilisateur avec le role SUPERVISEUR uniquement", async () => {
        // Given
        await SuperviseurSqlModel.upsert({
          email: conseillerDtoPE.email?.replace(/pole-emploi/g, 'francetravail')
        })
        await SuperviseurSqlModel.upsert({
          email: conseillerDtoPE.email?.replace(/pole-emploi/g, 'francetravail')
        })

        // When
        const utilisateur = await repository.getConseiller(
          conseillerDtoPE.idAuthentification
        )

        // Then
        expect(utilisateur).to.deep.equal(
          unUtilisateurConseiller({
            id: conseillerDtoPE.id,
            email: conseillerDtoPE.email!,
            idAuthentification: conseillerDtoPE.idAuthentification,
            profil: unProfilFT(),
            roles: [Authentification.Role.SUPERVISEUR]
          })
        )
      })
    })

    describe("quand c'est un conseiller superviseur dans plusieurs structures de la même structure de référence", () => {
      it("retourne l'utilisateur avec le role SUPERVISEUR", async () => {
        // Given
        await SuperviseurSqlModel.upsert({
          email: conseillerDtoPE.email
        })
        await SuperviseurSqlModel.upsert({
          email: conseillerDtoPE.email
        })

        // When
        const utilisateur = await repository.getConseiller(
          conseillerDtoPE.idAuthentification
        )

        // Then
        expect(utilisateur).to.deep.equal(
          unUtilisateurConseiller({
            id: conseillerDtoPE.id,
            email: conseillerDtoPE.email!,
            idAuthentification: conseillerDtoPE.idAuthentification,
            profil: unProfilFT(),
            roles: [Authentification.Role.SUPERVISEUR]
          })
        )
      })
    })
  })

  describe('getJeuneByStructure', () => {
    const conseillerDto = unConseillerDto({
      idAuthentification: 'id-authentification-conseiller',
      structure: Core.Structure.MILO
    })

    beforeEach(async () => {
      // Given
      await ConseillerSqlModel.creer(conseillerDto)
      await JeuneSqlModel.creer(
        unJeuneDto({
          idAuthentification: 'id-authentification-jeune',
          structure: Core.Structure.MILO,
          datePremiereConnexion: uneDate()
        })
      )
    })
    it("retourne l'utilisateur quand il existe", async () => {
      // When
      const utilisateur = await repository.getJeuneByStructureEtDispositifs(
        'id-authentification-jeune',
        TOUT_MILO
      )

      // Then
      expect(utilisateur).to.deep.equal(
        unUtilisateurJeune({
          datePremiereConnexion: uneDate(),
          profil: unProfilMilo(Profil.Dispositif.CEJ)
        })
      )
    })

    it("retourne undefined quand il n'existe pas", async () => {
      // When
      const utilisateur = await repository.getJeuneByStructureEtDispositifs(
        'plop',
        TOUT_MILO
      )

      // Then
      expect(utilisateur).to.deep.equal(undefined)
    })

    it('route vers la table jeune_invite quand la structure est INVITE', async () => {
      // Given : l'invité vit dans jeune_invite, pas dans jeune
      await JeuneInviteSqlModel.creer(
        unJeuneInviteDto({
          id: 'invite-en-base',
          idAuthentification: 'sub-invite',
          prenom: 'Malek'
        })
      )

      // When
      const utilisateur = await repository.getJeuneByStructureEtDispositifs(
        'sub-invite',
        TOUT_INVITE
      )

      // Then : c'est ce chemin qui permet à Connect de retrouver l'invité au refresh
      expect(utilisateur).to.deep.equal({
        id: 'invite-en-base',
        idAuthentification: 'sub-invite',
        prenom: 'Malek',
        nom: '',
        profil: unProfilInvite(),
        type: Authentification.Type.JEUNE,
        appVersion: '1.8.1',
        installationId: '123456',
        roles: []
      })
    })
  })

  describe('getJeuneInvite', () => {
    it("retourne l'invité quand il existe", async () => {
      // Given
      await JeuneInviteSqlModel.creer(
        unJeuneInviteDto({ idAuthentification: 'sub-invite' })
      )

      // When
      const utilisateur = await repository.getJeuneInvite('sub-invite')

      // Then
      expect(utilisateur?.type).to.equal(Authentification.Type.JEUNE)
      expect(utilisateur?.profil).to.deep.equal(unProfilInvite())
      expect(utilisateur?.nom).to.equal('')
    })

    it("retourne undefined quand il n'existe pas", async () => {
      // When
      const utilisateur = await repository.getJeuneInvite('inconnu')

      // Then
      expect(utilisateur).to.equal(undefined)
    })
  })

  describe('creerJeuneInvite', () => {
    it('insère un invité en base', async () => {
      // When
      await repository.creerJeuneInvite({
        id: 'nouvel-invite',
        idAuthentification: 'nouveau-sub',
        prenom: 'Invité',
        dateCreation: uneDate()
      })

      // Then
      const inDb = await JeuneInviteSqlModel.findByPk('nouvel-invite')
      expect(inDb).not.to.equal(null)
      expect(inDb!.idAuthentification).to.equal('nouveau-sub')
      expect(inDb!.prenom).to.equal('Invité')
    })
  })

  describe('getJeune', () => {
    const conseillerDto = unConseillerDto({
      idAuthentification: 'id-authentification-conseiller',
      structure: Core.Structure.MILO
    })

    beforeEach(async () => {
      // Given
      await ConseillerSqlModel.creer(conseillerDto)
      await JeuneSqlModel.creer(
        unJeuneDto({
          idAuthentification: 'id-authentification-jeune',
          structure: Core.Structure.MILO,
          datePremiereConnexion: uneDate()
        })
      )
    })
    it("retourne l'utilisateur quand il existe", async () => {
      // When
      const utilisateur = await repository.getJeuneByIdAuthentification(
        'id-authentification-jeune'
      )

      // Then
      expect(utilisateur).to.deep.equal(
        unUtilisateurJeune({
          datePremiereConnexion: uneDate(),
          profil: unProfilMilo(Profil.Dispositif.CEJ)
        })
      )
    })

    it("retourne undefined quand il n'existe pas", async () => {
      // When
      const utilisateur = await repository.getJeuneByIdAuthentification('plop')

      // Then
      expect(utilisateur).to.deep.equal(undefined)
    })
  })

  describe('getJeuneById', () => {
    const conseillerDto = unConseillerDto({
      idAuthentification: 'id-authentification-conseiller',
      structure: Core.Structure.MILO
    })

    it("retourne l'utilisateur quand il existe", async () => {
      // Given
      await ConseillerSqlModel.creer(conseillerDto)
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: 'ABCDE',
          idAuthentification: 'id-authentification-jeune',
          structure: Core.Structure.MILO,
          datePremiereConnexion: uneDate()
        })
      )
      // When
      const utilisateur = await repository.getJeuneById('ABCDE')

      // Then
      expect(utilisateur).to.deep.equal(
        unUtilisateurJeune({
          datePremiereConnexion: uneDate(),
          profil: unProfilMilo(Profil.Dispositif.CEJ)
        })
      )
    })

    it("retourne undefined quand il n'existe pas", async () => {
      // When
      const utilisateur = await repository.getJeuneById('plop')

      // Then
      expect(utilisateur).to.deep.equal(undefined)
    })
  })

  describe('getJeuneByEmail', () => {
    beforeEach(async () => {
      // Given
      await ConseillerSqlModel.creer(
        unConseillerDto({
          idAuthentification: 'id-authentification-conseiller',
          structure: Core.Structure.MILO
        })
      )
      await JeuneSqlModel.creer(
        unJeuneDto({
          idAuthentification: 'id-authentification-jeune',
          email: 'john.doe@plop.io',
          structure: Core.Structure.MILO,
          datePremiereConnexion: uneDate()
        })
      )
    })
    describe("quand c'est un jeune connu par son email", () => {
      it("retourne l'utilisateur quand il existe", async () => {
        // When
        const utilisateur = await repository.getJeuneByEmail('john.doe@plop.io')

        // Then
        expect(utilisateur).to.deep.equal(
          unUtilisateurJeune({
            datePremiereConnexion: uneDate(),
            profil: unProfilMilo(Profil.Dispositif.CEJ)
          })
        )
      })
      it("retourne undefined quand l'email n'existe pas", async () => {
        // When
        const utilisateur = await repository.getJeuneByEmail(
          'email@passemploi.com'
        )

        // Then
        expect(utilisateur).to.be.undefined()
      })
      it("retourne l'utilisateur de la structure demandée uniquement", async () => {
        // When
        const utilisateurMilo = await repository.getJeuneByEmail(
          'john.doe@plop.io',
          Profil.Structure.MILO
        )
        const utilisateurPE = await repository.getJeuneByEmail(
          'john.doe@plop.io',
          Profil.Structure.FRANCE_TRAVAIL
        )

        // Then
        expect(utilisateurMilo?.id).to.equal('ABCDE')
        expect(utilisateurPE).to.be.undefined()
      })
    })
  })

  describe('update', () => {
    const unConseiller = unConseillerDto({
      idAuthentification: 'id-authentification-conseiller',
      structure: Core.Structure.MILO
    })
    const unJeune = unJeuneDto({
      id: 'id-jeune',
      email: 'john.doe@plop.io',
      structure: Core.Structure.MILO
    })

    beforeEach(async () => {
      // Given
      await ConseillerSqlModel.creer(unConseiller)
      await JeuneSqlModel.creer(unJeune)
    })
    it("met à jour l'utilisateur de type JEUNE", async () => {
      // When
      const unJeuneMisAJour: Authentification.Utilisateur = {
        id: unJeune.id,
        type: Authentification.Type.JEUNE,
        profil: unProfilMilo(Profil.Dispositif.CEJ),
        roles: [],
        nom: 'nouveauNom',
        prenom: 'nouveauPrenom',
        email: 'nouveauEmail',
        idAuthentification: 'nouvelIdAuthentification',
        dateDerniereConnexion: uneDate(),
        datePremiereConnexion: uneDate()
      }
      await repository.update(unJeuneMisAJour)

      // Then
      const utilisateur = await repository.getJeuneByStructureEtDispositifs(
        'nouvelIdAuthentification',
        TOUT_MILO
      )
      expect(utilisateur).to.deep.equal(unJeuneMisAJour)
    })
    it("conserve l'id dossier d'un jeune MILO", async () => {
      const jeuneAvant = await JeuneSqlModel.findByPk(unJeune.id)
      expect(jeuneAvant?.idPartenaire).to.deep.equal(unJeune.idPartenaire)

      // When
      const unJeuneMisAJour: Authentification.Utilisateur = {
        id: unJeune.id,
        type: Authentification.Type.JEUNE,
        profil: unProfilMilo(),
        roles: [],
        nom: 'nouveauNom',
        prenom: 'nouveauPrenom',
        email: 'nouveauEmail',
        idAuthentification: 'nouvelIdAuthentification',
        dateDerniereConnexion: uneDate()
      }
      await repository.update(unJeuneMisAJour)

      // Then
      const jeune = await JeuneSqlModel.findByPk(unJeune.id)
      expect(jeune?.idPartenaire).to.deep.equal(unJeune.idPartenaire)
    })
    it("met à jour l'utilisateur de type CONSEILLER", async () => {
      // When
      const unConseillerMisAJour: Authentification.Utilisateur = {
        id: unConseiller.id,
        type: Authentification.Type.CONSEILLER,
        profil: unProfilMilo(),
        roles: [],
        nom: 'nouveauNom',
        prenom: 'nouveauPrenom',
        email: 'nouveauEmail',
        idAuthentification: 'nouvelIdAuthentification',
        dateDerniereConnexion: uneDate(),
        datePremiereConnexion: uneDatetime().toJSDate(),
        username: 'milou'
      }
      await repository.update(unConseillerMisAJour)

      // Then
      const utilisateur = await repository.getConseiller(
        'nouvelIdAuthentification'
      )

      const expectedConseillerUtilisateur = {
        ...unConseillerMisAJour,
        roles: [Authentification.Role.SUPERVISEUR]
      }
      expect(utilisateur).to.deep.equal(expectedConseillerUtilisateur)
    })
  })

  describe('save', () => {
    describe("quand c'est un conseiller", () => {
      it("met à jour l'utilisateur", async () => {
        // When
        await repository.save(unUtilisateurConseiller(), uneDate())

        // Then
        const utilisateur = await repository.getConseiller(
          'id-authentification-conseiller'
        )

        expect(utilisateur).to.deep.equal(
          unUtilisateurConseiller({
            roles: [Authentification.Role.SUPERVISEUR],
            datePremiereConnexion: uneDate()
          })
        )
      })
    })
    describe("quand c'est un conseiller deja existant", () => {
      it("met à jour l'utilisateur sans mettre à jour la date de création", async () => {
        // Given
        const utilisateurConseiller = unUtilisateurConseiller()
        const nouvelEmail = 'test@test.com'
        const dateCreation = uneDatetime().toJSDate()

        // When
        await repository.save(utilisateurConseiller, dateCreation)
        await repository.save({
          ...utilisateurConseiller,
          email: nouvelEmail
        })

        // Then
        const utilisateur = await repository.getConseiller(
          'id-authentification-conseiller'
        )

        const conseiller = utilisateur
          ? await ConseillerSqlModel.findOne({ where: { id: utilisateur.id } })
          : undefined

        expect(utilisateur).to.deep.equal(
          unUtilisateurConseiller({
            email: nouvelEmail,
            roles: [Authentification.Role.SUPERVISEUR]
          })
        )

        expect(conseiller?.dateCreation).to.deep.equal(dateCreation)
      })
    })
  })

  describe('updateJeune', () => {
    let jeune
    let jeuneTrouve: JeuneSqlModel | null
    beforeEach(async () => {
      // Given
      const conseiller = unConseillerDto()
      jeune = unJeuneDto({ idConseiller: conseiller.id })
      await ConseillerSqlModel.create(conseiller)
      await JeuneSqlModel.create(jeune)

      // When
      await repository.updateJeune({
        id: jeune.id,
        idAuthentification: 'un-nouveau-id'
      })
      jeuneTrouve = await JeuneSqlModel.findByPk(jeune.id)
    })
    it("met à jour l'id jeune", async () => {
      // Then
      expect(jeuneTrouve?.idAuthentification).to.equal('un-nouveau-id')
    })
  })

  describe('remplacerIdAuthentificationJeune', () => {
    it("range l'ancien identifiant dans id_authentification_precedent", async () => {
      // Given
      const conseiller = unConseillerDto()
      const jeune = unJeuneDto({
        idConseiller: conseiller.id,
        idAuthentification: 'sub-france-travail'
      })
      await ConseillerSqlModel.create(conseiller)
      await JeuneSqlModel.create(jeune)

      // When
      const remplace = await repository.remplacerIdAuthentificationJeune(
        jeune.id,
        'sub-milo'
      )

      // Then
      expect(remplace).to.be.true()
      const jeuneTrouve = await JeuneSqlModel.findByPk(jeune.id)
      expect(jeuneTrouve?.idAuthentification).to.equal('sub-milo')
      expect(jeuneTrouve?.idAuthentificationPrecedent).to.equal(
        'sub-france-travail'
      )
    })
  })

  describe('remplacerIdAuthentificationJeune quand le jeune a déjà été rattaché', () => {
    it("ne modifie rien et conserve l'identifiant France Travail", async () => {
      // Given
      const conseiller = unConseillerDto()
      const jeune = unJeuneDto({
        idConseiller: conseiller.id,
        idAuthentification: 'sub-france-travail'
      })
      await ConseillerSqlModel.create(conseiller)
      await JeuneSqlModel.create(jeune)
      await repository.remplacerIdAuthentificationJeune(jeune.id, 'sub-milo')

      // When
      const remplace = await repository.remplacerIdAuthentificationJeune(
        jeune.id,
        'sub-milo-2'
      )

      // Then
      expect(remplace).to.be.false()
      const jeuneTrouve = await JeuneSqlModel.findByPk(jeune.id)
      expect(jeuneTrouve?.idAuthentification).to.equal('sub-milo')
      expect(jeuneTrouve?.idAuthentificationPrecedent).to.equal(
        'sub-france-travail'
      )
    })
  })

  describe('getJeuneMiloByIdAuthentificationPrecedent', () => {
    beforeEach(async () => {
      const conseiller = unConseillerDto()
      await ConseillerSqlModel.create(conseiller)
      await JeuneSqlModel.create(
        unJeuneDto({
          id: 'jeune-rattache',
          idConseiller: conseiller.id,
          structure: Core.Structure.MILO,
          email: 'rattache@plop.io',
          idAuthentification: 'sub-milo',
          idAuthentificationPrecedent: 'sub-france-travail'
        })
      )
      await JeuneSqlModel.create(
        unJeuneDto({
          id: 'jeune-ft',
          idConseiller: conseiller.id,
          structure: Core.Structure.POLE_EMPLOI,
          email: 'ft@plop.io',
          idAuthentification: 'sub-ft-2',
          idAuthentificationPrecedent: 'sub-ancien-ft'
        })
      )
    })

    it('retrouve le jeune MILO par son ancien identifiant', async () => {
      // When
      const utilisateur =
        await repository.getJeuneMiloByIdAuthentificationPrecedent(
          'sub-france-travail'
        )

      // Then
      expect(utilisateur?.id).to.equal('jeune-rattache')
      expect(utilisateur?.idAuthentificationPrecedent).to.equal(
        'sub-france-travail'
      )
    })

    it("ne retrouve pas un jeune qui n'est pas MILO", async () => {
      // When
      const utilisateur =
        await repository.getJeuneMiloByIdAuthentificationPrecedent(
          'sub-ancien-ft'
        )

      // Then
      expect(utilisateur).to.be.undefined()
    })
  })

  describe('recupererAccesPartenaire', () => {
    it('récupère le token pour appeler l’API partenaire', async () => {
      // Given
      oidcClient.exchangeToken.resolves('accesPartenaire')

      // When
      const accesPartenaire = await repository.recupererAccesPartenaire(
        'bearer',
        Profil.Structure.MILO
      )

      // Then
      expect(oidcClient.exchangeToken).to.have.been.calledOnceWithExactly(
        'bearer',
        Profil.Structure.MILO
      )
      expect(accesPartenaire).to.equal('accesPartenaire')
    })
  })

  describe('seFairePasserPourUnConseiller', () => {
    it('récupère le token du conseiller pour appeler l’API partenaire', async () => {
      // Given
      await ConseillerSqlModel.creer(
        unConseillerDto({
          id: 'id-conseiller',
          idAuthentification: 'id-authentification-conseiller'
        })
      )
      oidcClient.exchangeToken.resolves('accesPartenaireConseiller')

      // When
      const resultAccesPartenaireConseiller =
        await repository.seFairePasserPourUnConseiller(
          'id-conseiller',
          'bearer',
          Profil.Structure.MILO
        )

      // Then
      expect(oidcClient.exchangeToken).to.have.been.calledOnceWithExactly(
        'bearer',
        Profil.Structure.MILO,
        { sub: 'id-authentification-conseiller', type: 'CONSEILLER' }
      )
      expect(isSuccess(resultAccesPartenaireConseiller)).to.equal(true)
      expect(
        (resultAccesPartenaireConseiller as Success<string>).data
      ).to.equal('accesPartenaireConseiller')
    })

    it('échoue si le conseiller n’existe pas', async () => {
      // When
      const resultAccesPartenaireConseiller =
        await repository.seFairePasserPourUnConseiller(
          'id-conseiller',
          'bearer',
          Profil.Structure.MILO
        )

      // Then
      expect(oidcClient.exchangeToken).not.to.have.been.called()
      expect(isFailure(resultAccesPartenaireConseiller)).to.equal(true)
      expect(
        (resultAccesPartenaireConseiller as Failure).error
      ).to.be.an.instanceOf(NonTrouveError)
    })

    it('échoue si le conseiller est inactif depuis trop longtemps', async () => {
      // Given
      await ConseillerSqlModel.creer(
        unConseillerDto({
          id: 'id-conseiller',
          idAuthentification: 'id-authentification-conseiller'
        })
      )
      oidcClient.exchangeToken.throws(new UnauthorizedException())

      // When
      const resultAccesPartenaireConseiller =
        await repository.seFairePasserPourUnConseiller(
          'id-conseiller',
          'bearer',
          Profil.Structure.MILO
        )

      // Then
      expect(isFailure(resultAccesPartenaireConseiller)).to.equal(true)
      expect(
        (resultAccesPartenaireConseiller as Failure).error
      ).to.be.an.instanceOf(ConseillerInactifError)
    })
  })
})
