import { HttpStatus, INestApplication } from '@nestjs/common'
import * as request from 'supertest'
import { EnregistrerVerificationStatutFTCommandHandler } from '../../../src/application/commands/enregistrer-verification-statut-ft.command.handler'
import { UpdateUtilisateurInviteCommandHandler } from '../../../src/application/commands/update-utilisateur-invite.command.handler'
import {
  UpdateUtilisateurCommand,
  UpdateUtilisateurCommandHandler
} from '../../../src/application/commands/update-utilisateur.command.handler'
import {
  ConseillerNonValide,
  NonTraitableError,
  NonTraitableReason,
  NonTrouveError
} from '../../../src/building-blocks/types/domain-error'
import { failure, success } from '../../../src/building-blocks/types/result'
import { Authentification } from '../../../src/domain/authentification'
import { Core } from '../../../src/domain/core'
import {
  GetUtilisateurQueryParams,
  PutUtilisateurPayload
} from '../../../src/infrastructure/routes/validation/authentification.inputs'
import { unUtilisateurQueryModel } from '../../fixtures/query-models/authentification.query-model.fixtures'
import { expect, StubbedClass, stubClass } from '../../utils'
import { ensureUserAuthenticationFailsIfInvalid } from '../../utils/ensure-user-authentication-fails-if-invalid'
import { getApplicationWithStubbedDependencies } from '../../utils/module-for-testing'
import {
  GetUtilisateurQuery,
  GetUtilisateurQueryHandler
} from '../../../src/application/queries/get-utilisateur.query.handler'
import { unProfilFT, unProfilMilo } from '../../fixtures/profil.fixture'
import { Profil } from '../../../src/domain/profil'

let updateUtilisateurCommandHandler: StubbedClass<UpdateUtilisateurCommandHandler>
let updateUtilisateurInviteCommandHandler: StubbedClass<UpdateUtilisateurInviteCommandHandler>
let getUtilisateurQueryHandler: StubbedClass<GetUtilisateurQueryHandler>
let enregistrerVerificationStatutFTCommandHandler: StubbedClass<EnregistrerVerificationStatutFTCommandHandler>

describe('AuthentificationController', () => {
  updateUtilisateurCommandHandler = stubClass(UpdateUtilisateurCommandHandler)
  getUtilisateurQueryHandler = stubClass(GetUtilisateurQueryHandler)
  let app: INestApplication

  before(async () => {
    app = await getApplicationWithStubbedDependencies()
    updateUtilisateurCommandHandler = app.get(UpdateUtilisateurCommandHandler)
    updateUtilisateurInviteCommandHandler = app.get(
      UpdateUtilisateurInviteCommandHandler
    )
    getUtilisateurQueryHandler = app.get(GetUtilisateurQueryHandler)
    enregistrerVerificationStatutFTCommandHandler = app.get(
      EnregistrerVerificationStatutFTCommandHandler
    )
  })

  describe('PUT auth/users/invite/:idUtilisateurAuth', () => {
    // Connect fabrique ce sub avec uuid.v4()
    const subInvite = '7f3d1c9a-2b4e-4f1a-8c6d-5e0a9b7c3d21'

    it("crée/retourne l'invité sans données d'IDP", async () => {
      // Given
      const utilisateur = unUtilisateurQueryModel({
        prenom: 'Invité',
        structure: Core.Structure.INVITE
      })
      updateUtilisateurInviteCommandHandler.execute.resolves(
        success(utilisateur)
      )

      // When - Then
      const result = await request(app.getHttpServer())
        .put(`/auth/users/invite/${subInvite}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .expect(HttpStatus.OK)

      expect(
        updateUtilisateurInviteCommandHandler.execute
      ).to.have.been.calledOnceWithExactly({
        idUtilisateurAuth: subInvite
      })
      // JSON.parse/stringify : le corps HTTP élimine les champs undefined (username)
      expect(result.body).to.deep.equal(JSON.parse(JSON.stringify(utilisateur)))
    })

    it("rejette un sub qui n'est pas un uuid v4 sans créer d'invité", async () => {
      // When - Then
      await request(app.getHttpServer())
        .put('/auth/users/invite/un-sub-invite')
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        updateUtilisateurInviteCommandHandler.execute
      ).not.to.have.been.called()
    })
  })

  describe('PUT auth/users/:idUtilisateurAuth', () => {
    it('met à jour et retourne un utilisateur', async () => {
      // Given
      const utilisateur = unUtilisateurQueryModel({ username: 'test' })

      const body: PutUtilisateurPayload = {
        nom: 'Tavernier',
        prenom: 'Nils',
        type: Authentification.Type.CONSEILLER,
        email: 'nils.tavernier@passemploi.com',
        profil: unProfilMilo(),
        username: 'test'
      }

      const command: UpdateUtilisateurCommand = {
        ...body,
        idUtilisateurAuth: 'nilstavernier'
      }

      updateUtilisateurCommandHandler.execute.resolves(success(utilisateur))

      // When - Then
      const result = await request(app.getHttpServer())
        .put(`/auth/users/${command.idUtilisateurAuth}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send(body)
        .expect(HttpStatus.OK)

      expect(
        updateUtilisateurCommandHandler.execute
      ).to.have.been.calledOnceWithExactly(command)
      expect(result.body).to.deep.equal(utilisateur)
    })
    it('met à jour et retourne un utilisateur BENEFICIAIRE FT', async () => {
      // Given
      const utilisateur = unUtilisateurQueryModel({ username: 'test' })

      const body: PutUtilisateurPayload = {
        nom: 'Tavernier',
        prenom: 'Nils',
        type: Authentification.Type.JEUNE,
        email: 'nils.tavernier@passemploi.com',
        profil: unProfilFT(null),
        username: 'test'
      }

      const command: UpdateUtilisateurCommand = {
        ...body,
        idUtilisateurAuth: 'nilstavernier'
      }

      updateUtilisateurCommandHandler.execute.resolves(success(utilisateur))

      // When - Then
      const result = await request(app.getHttpServer())
        .put(`/auth/users/${command.idUtilisateurAuth}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send(body)
        .expect(HttpStatus.OK)

      expect(
        updateUtilisateurCommandHandler.execute
      ).to.have.been.calledOnceWithExactly(command)
      expect(result.body).to.deep.equal(utilisateur)
    })

    it("retourne 404 quand le user n'existe pas", async () => {
      // Given
      const body: PutUtilisateurPayload = {
        nom: 'Tavernier',
        prenom: 'Nils',
        type: Authentification.Type.CONSEILLER,
        email: 'nils.tavernier@passemploi.com',
        profil: unProfilMilo()
      }

      const command: UpdateUtilisateurCommand = {
        ...body,
        idUtilisateurAuth: 'nilstavernier'
      }

      updateUtilisateurCommandHandler.execute
        .withArgs(command)
        .resolves(
          failure(new NonTrouveError('Utilisateur', command.idUtilisateurAuth))
        )

      // When - Then
      await request(app.getHttpServer())
        .put(`/auth/users/${command.idUtilisateurAuth}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send(body)
        .expect(HttpStatus.NOT_FOUND)
    })

    it('retourne 422 quand Non Traitable', async () => {
      // Given
      const body: PutUtilisateurPayload = {
        nom: 'Tavernier',
        prenom: 'Nils',
        type: Authentification.Type.CONSEILLER,
        email: 'nils.tavernier@passemploi.com',
        profil: unProfilMilo()
      }

      const command: UpdateUtilisateurCommand = {
        ...body,
        idUtilisateurAuth: 'nilstavernier'
      }

      updateUtilisateurCommandHandler.execute
        .withArgs(command)
        .resolves(
          failure(
            new NonTraitableError('Utilisateur', command.idUtilisateurAuth)
          )
        )

      // When - Then
      await request(app.getHttpServer())
        .put(`/auth/users/${command.idUtilisateurAuth}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send(body)
        .expect(HttpStatus.UNPROCESSABLE_ENTITY)
    })

    it('retourne 422 quand Non Traitable MILO', async () => {
      // Given
      const body: PutUtilisateurPayload = {
        nom: 'Tavernier',
        prenom: 'Nils',
        type: Authentification.Type.CONSEILLER,
        email: 'nils.tavernier@passemploi.com',
        profil: unProfilMilo()
      }

      const command: UpdateUtilisateurCommand = {
        ...body,
        idUtilisateurAuth: 'nilstavernier'
      }

      updateUtilisateurCommandHandler.execute
        .withArgs(command)
        .resolves(
          failure(
            new NonTraitableError(
              'Utilisateur',
              command.idUtilisateurAuth,
              NonTraitableReason.UTILISATEUR_DEJA_MILO
            )
          )
        )

      // When - Then
      await request(app.getHttpServer())
        .put(`/auth/users/${command.idUtilisateurAuth}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send(body)
        .expect(HttpStatus.UNPROCESSABLE_ENTITY)
    })

    it('retourne 400 quand on veut créer un utilisateur mauvaise structure', async () => {
      // Given
      const body: PutUtilisateurPayload = {
        nom: 'Tavernier',
        prenom: 'Nils',
        type: Authentification.Type.CONSEILLER,
        email: 'nils.tavernier@passemploi.com',
        profil: { structure: 'MILOU' as Profil.Structure, dispositif: null },
        username: 'test'
      }

      const command: UpdateUtilisateurCommand = {
        ...body,
        idUtilisateurAuth: 'nilstavernier'
      }

      updateUtilisateurCommandHandler.execute
        .withArgs(command)
        .resolves(failure(new ConseillerNonValide()))

      // When - Then
      await request(app.getHttpServer())
        .put(`/auth/users/${command.idUtilisateurAuth}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send(body)
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('retourne 400 quand on veut créer un utilisateur Milo avec des champs manquants', async () => {
      // Given
      const body: PutUtilisateurPayload = {
        type: Authentification.Type.CONSEILLER,
        profil: unProfilMilo()
      }

      const command: UpdateUtilisateurCommand = {
        ...body,
        idUtilisateurAuth: 'nilstavernier'
      }

      updateUtilisateurCommandHandler.execute
        .withArgs(command)
        .resolves(failure(new ConseillerNonValide()))

      // When - Then
      await request(app.getHttpServer())
        .put(`/auth/users/${command.idUtilisateurAuth}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send(body)
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('retourne 400 quand on veut créer un utilisateur avec mauvais type', async () => {
      // Given
      const body: PutUtilisateurPayload = {
        nom: 'Tavernier',
        prenom: 'Nils',
        type: 'BENEF' as Authentification.Type,
        email: 'nils.tavernier@passemploi.com',
        profil: unProfilMilo(),
        username: 'test'
      }

      const command: UpdateUtilisateurCommand = {
        ...body,
        idUtilisateurAuth: 'nilstavernier'
      }

      updateUtilisateurCommandHandler.execute
        .withArgs(command)
        .resolves(failure(new ConseillerNonValide()))

      // When - Then
      await request(app.getHttpServer())
        .put(`/auth/users/${command.idUtilisateurAuth}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send(body)
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('retourne 400 quand on veut créer un utilisateur avec un email invalide', async () => {
      // Given
      const body: PutUtilisateurPayload = {
        email: 'plop',
        type: Authentification.Type.CONSEILLER,
        profil: unProfilMilo()
      }

      const command: UpdateUtilisateurCommand = {
        ...body,
        idUtilisateurAuth: 'nilstavernier'
      }

      updateUtilisateurCommandHandler.execute
        .withArgs(command)
        .resolves(failure(new ConseillerNonValide()))

      // When - Then
      await request(app.getHttpServer())
        .put(`/auth/users/${command.idUtilisateurAuth}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send(body)
        .expect(HttpStatus.BAD_REQUEST)
    })

    describe('est sécurisée', () => {
      it('retourne 401 API KEY non présente', async () => {
        // When - Then
        const result = await request(app.getHttpServer())
          .put(`/auth/users/fake-id`)
          .expect(HttpStatus.UNAUTHORIZED)

        expect(result.body).to.deep.equal({
          statusCode: 401,
          message: "API KEY non présent dans le header 'X-API-KEY'",
          error: 'Unauthorized'
        })
      })
      it('retourne 401 API KEY non valide', async () => {
        // When - Then
        const result = await request(app.getHttpServer())
          .put(`/auth/users/fake-id`)
          .set({ 'X-API-KEY': 'api-key-keycloak-invalide' })
          .expect(HttpStatus.UNAUTHORIZED)

        expect(result.body).to.deep.equal({
          statusCode: 401,
          message: 'API KEY non valide',
          error: 'Unauthorized'
        })
      })
    })
  })
  describe('GET auth/users/:idAuthentification', () => {
    it('retourne un utilisateur', async () => {
      // Given
      const qp: GetUtilisateurQueryParams = {
        typeUtilisateur: Authentification.Type.CONSEILLER,
        structure: Profil.Structure.MILO
      }
      const query: GetUtilisateurQuery = {
        idAuthentification: 'test-sub',
        typeUtilisateur: qp.typeUtilisateur,
        profil: unProfilMilo()
      }
      const utilisateur = {
        ...unUtilisateurQueryModel({ username: 'test' }),
        doitVerifierStatutFT: false
      }
      getUtilisateurQueryHandler.execute
        .withArgs(query)
        .resolves(success(utilisateur))

      // When - Then
      const result = await request(app.getHttpServer())
        .get(`/auth/users/${query.idAuthentification}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .query(qp)
        .expect(HttpStatus.OK)

      expect(result.body).to.deep.equal(utilisateur)
    })

    it("retourne 404 quand l'utilisateur n'existe pas", async () => {
      // Given
      const qp: GetUtilisateurQueryParams = {
        typeUtilisateur: Authentification.Type.CONSEILLER,
        structure: Profil.Structure.MILO
      }
      const query: GetUtilisateurQuery = {
        idAuthentification: 'test-sub',
        typeUtilisateur: qp.typeUtilisateur,
        profil: unProfilMilo()
      }
      getUtilisateurQueryHandler.execute
        .withArgs(query)
        .resolves(
          failure(new NonTrouveError('Utilisateur', query.idAuthentification))
        )

      // When - Then
      await request(app.getHttpServer())
        .get(`/auth/users/${query.idAuthentification}`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .query(qp)
        .expect(HttpStatus.NOT_FOUND)
    })

    it("retourne 400 quand la structure n'est pas admise", async () => {
      // Given
      const qp = {
        typeUtilisateur: Authentification.Type.CONSEILLER,
        structure: 'RSA'
      }

      // When - Then
      await request(app.getHttpServer())
        .get(`/auth/users/un-id`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .query(qp)
        .expect(HttpStatus.BAD_REQUEST)
    })

    it("retourne 400 quand le type n'est pas admis", async () => {
      // Given
      const qp: GetUtilisateurQueryParams = {
        typeUtilisateur: Authentification.Type.SUPPORT,
        structure: Profil.Structure.MILO
      }

      // When - Then
      await request(app.getHttpServer())
        .get(`/auth/users/un-id`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .query(qp)
        .expect(HttpStatus.BAD_REQUEST)
    })

    describe('est sécurisée', () => {
      it('retourne 401 API KEY non présente', async () => {
        // When - Then
        const result = await request(app.getHttpServer())
          .get(`/auth/users/fake-id`)
          .expect(HttpStatus.UNAUTHORIZED)

        expect(result.body).to.deep.equal({
          statusCode: 401,
          message: "API KEY non présent dans le header 'X-API-KEY'",
          error: 'Unauthorized'
        })
      })
      it('retourne 401 API KEY non valide', async () => {
        // When - Then
        const result = await request(app.getHttpServer())
          .get(`/auth/users/fake-id`)
          .set({ 'X-API-KEY': 'api-key-invalide' })
          .expect(HttpStatus.UNAUTHORIZED)

        expect(result.body).to.deep.equal({
          statusCode: 401,
          message: 'API KEY non valide',
          error: 'Unauthorized'
        })
      })
    })
  })
  describe('PUT auth/users/:idAuthentification/dispositif', () => {
    const idAuthentification = 'sub-ft'
    const utilisateur = {
      ...unUtilisateurQueryModel({
        type: Authentification.Type.JEUNE,
        username: 'jeune-ft',
        structure: Core.Structure.FT_DEMANDEUR_D_EMPLOI,
        profil: unProfilFT(Profil.Dispositif.DEMANDEUR_D_EMPLOI)
      }),
      doitVerifierStatutFT: false
    }

    it('enregistre le dispositif lu chez France Travail', async () => {
      // Given
      enregistrerVerificationStatutFTCommandHandler.execute
        .withArgs({
          idAuthentification,
          resultat: { dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI }
        })
        .resolves(success(utilisateur))

      // When - Then
      const result = await request(app.getHttpServer())
        .put(`/auth/users/${idAuthentification}/dispositif`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send({ dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI })
        .expect(HttpStatus.OK)

      expect(result.body).to.deep.equal(utilisateur)
    })

    it("enregistre l'échec de la vérification", async () => {
      // Given
      enregistrerVerificationStatutFTCommandHandler.execute
        .withArgs({ idAuthentification, resultat: { echec: true } })
        .resolves(success(utilisateur))

      // When - Then
      await request(app.getHttpServer())
        .put(`/auth/users/${idAuthentification}/dispositif`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send({ echec: true })
        .expect(HttpStatus.OK)
    })

    it('retourne 404 quand le jeune est inconnu', async () => {
      // Given
      enregistrerVerificationStatutFTCommandHandler.execute
        .withArgs({ idAuthentification, resultat: { echec: true } })
        .resolves(failure(new NonTrouveError('Jeune', idAuthentification)))

      // When - Then
      await request(app.getHttpServer())
        .put(`/auth/users/${idAuthentification}/dispositif`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send({ echec: true })
        .expect(HttpStatus.NOT_FOUND)
    })

    it('retourne 400 pour un dispositif qui ne se lit pas chez France Travail', async () => {
      await request(app.getHttpServer())
        .put(`/auth/users/${idAuthentification}/dispositif`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send({ dispositif: Profil.Dispositif.CEJ })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('retourne 400 sans dispositif ni échec', async () => {
      await request(app.getHttpServer())
        .put(`/auth/users/${idAuthentification}/dispositif`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send({})
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('retourne 400 quand echec ne vaut pas true', async () => {
      await request(app.getHttpServer())
        .put(`/auth/users/${idAuthentification}/dispositif`)
        .set({ 'X-API-KEY': 'api-key-keycloak' })
        .send({ echec: false })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('retourne 401 sans clé d’API valide', async () => {
      await request(app.getHttpServer())
        .put(`/auth/users/${idAuthentification}/dispositif`)
        .set({ 'X-API-KEY': 'mauvaise-cle' })
        .send({ echec: true })
        .expect(HttpStatus.UNAUTHORIZED)
    })
  })

  describe('POST auth/firebase/token', () => {
    ensureUserAuthenticationFailsIfInvalid('post', '/auth/firebase/token')
  })
})
