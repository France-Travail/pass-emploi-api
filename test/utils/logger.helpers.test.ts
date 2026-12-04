import { ValidationError } from '@nestjs/common'
import { IncomingMessage } from 'http'
import { ForeignKeyConstraintError } from 'sequelize'
import {
  NonTraitableError,
  NonTraitableReason,
  NonTrouveError
} from '../../src/building-blocks/types/domain-error'
import {
  aplatirErreursDeValidation,
  customLogLevel,
  pinoSerializers,
  serializeBodyForLog,
  toEcsError
} from '../../src/utils/logger.helpers'
import { expect } from './index'

describe('logger.helpers', () => {
  describe('toEcsError', () => {
    it('convertit une Error JS', () => {
      // When
      const result = toEcsError(new TypeError('boom'))

      // Then
      expect(result.type).to.equal('TypeError')
      expect(result.message).to.equal('boom')
      expect(result.stack_trace).to.be.a('string')
    })

    it('porte le code et le détail Postgres d’une erreur Sequelize, sans la requête', () => {
      // Given
      const erreurPostgres = Object.assign(
        new Error(
          'update or delete on table "jeune" violates foreign key constraint "plan_action_id_jeune_fkey" on table "plan_action"'
        ),
        {
          code: '23503',
          detail:
            'Key (id)=(id-jeune) is still referenced from table "plan_action".',
          sql: "DELETE FROM jeune WHERE id IN ('id-jeune') RETURNING id"
        }
      )

      // When
      const result = toEcsError(
        new ForeignKeyConstraintError({ parent: erreurPostgres })
      )

      // Then
      expect(result.type).to.equal('SequelizeForeignKeyConstraintError')
      expect(result.code).to.equal('23503')
      expect(result.message).to.equal(
        'update or delete on table "jeune" violates foreign key constraint "plan_action_id_jeune_fkey" on table "plan_action" : Key (id)=(id-jeune) is still referenced from table "plan_action".'
      )
      expect(JSON.stringify(result)).not.to.contain('DELETE FROM')
    })

    it('convertit un DomainError sans reason', () => {
      expect(toEcsError(new NonTrouveError('Jeune', 'id'))).to.deep.equal({
        type: 'NON_TROUVE',
        message: 'Jeune id non trouvé(e)'
      })
    })

    it('porte le reason d’un DomainError qui en a un', () => {
      // When
      const result = toEcsError(
        new NonTraitableError(
          'Utilisateur',
          'sub',
          NonTraitableReason.MIGRATION_PARCOURS_EMPLOI,
          'a@b.fr'
        )
      )

      // Then
      expect(result).to.deep.equal({
        type: 'NON_TRAITABLE',
        message: 'Utilisateur sub non traitable',
        reason: 'MIGRATION_PARCOURS_EMPLOI'
      })
    })

    it("convertit l'erreur d'un SuiviJob, objet { message, stack } sans classe Error", () => {
      expect(
        toEcsError({
          message: 'La lecture du référentiel Grist a échoué : timeout',
          stack: 'Error: timeout\n    at GristClient.recupererTable'
        })
      ).to.deep.equal({
        type: 'Error',
        message: 'La lecture du référentiel Grist a échoué : timeout',
        stack_trace: 'Error: timeout\n    at GristClient.recupererTable'
      })
    })

    it("omet stack_trace quand l'erreur d'un SuiviJob n'a pas de stack", () => {
      expect(
        toEcsError({ message: 'Aucune solution exploitable' })
      ).to.deep.equal({ type: 'Error', message: 'Aucune solution exploitable' })
    })

    it('convertit une valeur inconnue', () => {
      expect(toEcsError('oops')).to.deep.equal({
        type: 'Unknown',
        message: 'oops'
      })
    })
  })

  describe('serializeBodyForLog', () => {
    it('masque un jeton nommé en français', () => {
      // When
      const body = serializeBodyForLog({
        jetonConnecte: 'eyJ.secret.jwt',
        plan: { id: 'id-plan' }
      })

      // Then
      expect(body).to.equal(
        '{"jetonConnecte":"[Redacted]","plan":{"id":"id-plan"}}'
      )
    })
  })

  describe('pinoSerializers.req', () => {
    it("ajoute l'IP client résolue depuis Forwarded", () => {
      // When
      const req = pinoSerializers.req({
        id: 'id-requete',
        method: 'GET',
        url: '/jeunes',
        query: {},
        headers: {
          forwarded: 'for=86.195.150.131',
          'x-real-ip': '95.111.137.7'
        },
        remoteAddress: '10.0.0.1'
      })

      // Then
      expect(req.client_ip).to.equal('86.195.150.131')
    })

    it("se replie sur l'adresse distante sans Forwarded ni x-real-ip", () => {
      // When
      const req = pinoSerializers.req({
        id: 'id-requete',
        method: 'GET',
        url: '/jeunes',
        query: {},
        headers: {},
        remoteAddress: '10.0.0.1'
      })

      // Then
      expect(req.client_ip).to.equal('10.0.0.1')
    })
  })

  describe('aplatirErreursDeValidation', () => {
    it('remonte chaque contrainte avec son chemin, y compris sur un nœud qui a des enfants', () => {
      // Given
      const erreurs: ValidationError[] = [
        {
          property: 'plan',
          children: [
            {
              property: 'objectives',
              constraints: {
                arrayMaxSize: 'objectives must contain no more than 80 elements'
              },
              children: [
                {
                  property: '0',
                  children: [
                    {
                      property: 'titre',
                      constraints: { isNotEmpty: 'titre should not be empty' },
                      children: []
                    }
                  ]
                }
              ]
            },
            {
              property: 'id',
              constraints: { isUuid: 'id must be a UUID' },
              children: []
            }
          ]
        }
      ]

      // When
      const aplaties = aplatirErreursDeValidation(erreurs)

      // Then
      expect(aplaties).to.deep.equal([
        {
          property: 'plan.objectives',
          constraints: {
            arrayMaxSize: 'objectives must contain no more than 80 elements'
          }
        },
        {
          property: 'plan.objectives.0.titre',
          constraints: { isNotEmpty: 'titre should not be empty' }
        },
        {
          property: 'plan.id',
          constraints: { isUuid: 'id must be a UUID' }
        }
      ])
    })
  })

  describe('customLogLevel', () => {
    it('logue une réponse 200 en info', () => {
      const level = customLogLevel({} as IncomingMessage, { statusCode: 200 })
      expect(level).to.equal('info')
    })

    it('logue une réponse 500 en error', () => {
      const level = customLogLevel({} as IncomingMessage, { statusCode: 500 })
      expect(level).to.equal('error')
    })

    it('logue une erreur en error', () => {
      const level = customLogLevel(
        {} as IncomingMessage,
        { statusCode: 200 },
        new Error()
      )
      expect(level).to.equal('error')
    })

    it('ne logue pas un 429 refusé par le rate limit', () => {
      const requete = { refuseeParLeRateLimit: true } as IncomingMessage & {
        refuseeParLeRateLimit: boolean
      }
      const level = customLogLevel(requete, { statusCode: 429 })
      expect(level).to.equal('silent')
    })

    it('logue en info un 429 qui ne vient pas du rate limit (partenaire relayé)', () => {
      const level = customLogLevel({} as IncomingMessage, { statusCode: 429 })
      expect(level).to.equal('info')
    })
  })
})
