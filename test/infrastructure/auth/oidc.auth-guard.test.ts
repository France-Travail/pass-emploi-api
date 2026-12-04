import { ExecutionContext, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { expect } from 'chai'
import { generateKeyPair, SignJWT } from 'jose'
import nock from 'nock'
import { Configuration } from '../../../src/config/configuration'
import { Utilisateur } from '../../../src/domain/utilisateur'
import { JwtService } from '../../../src/infrastructure/auth/jwt.service'
import { OidcAuthGuard } from '../../../src/infrastructure/auth/oidc.auth-guard'
import {
  demarrerFournisseurOidc,
  ISSUER_TEST,
  SignerJeton
} from '../../utils/oidc'

describe('OidcAuthGuard', () => {
  let signer: SignerJeton
  let guard: OidcAuthGuard

  before(async () => {
    signer = await demarrerFournisseurOidc()
  })
  after(() => nock.cleanAll())

  beforeEach(() => {
    const configService = new ConfigService<Configuration, true>({
      oidc: { issuerUrl: ISSUER_TEST }
    })
    guard = new OidcAuthGuard(new JwtService(configService))
  })

  function contexte(authorization?: string): {
    context: ExecutionContext
    request: { utilisateur?: Utilisateur; header: unknown }
  } {
    const request: { utilisateur?: Utilisateur; header: unknown } = {
      header: (nom: string) =>
        nom === 'Authorization' ? authorization : undefined
    }
    const context = {
      switchToHttp: () => ({ getRequest: () => request })
    } as unknown as ExecutionContext
    return { context, request }
  }

  it("authentifie l'utilisateur d'un jeton valide", async () => {
    const jeton = await signer({ userId: 'jeune-1', userType: 'JEUNE' })
    const { context, request } = contexte(`Bearer ${jeton}`)

    expect(await guard.canActivate(context)).to.be.true
    expect(request.utilisateur).to.deep.equal({
      id: 'jeune-1',
      type: Utilisateur.Type.JEUNE
    })
  })

  it('refuse une requête sans jeton', async () => {
    await attendre401(guard.canActivate(contexte().context))
  })

  it('refuse un jeton expiré', async () => {
    const jeton = await signer(
      { userId: 'jeune-1', userType: 'JEUNE' },
      { expiration: '-1m' }
    )
    await attendre401(guard.canActivate(contexte(`Bearer ${jeton}`).context))
  })

  it("refuse un jeton d'un autre émetteur", async () => {
    const jeton = await signer(
      { userId: 'jeune-1', userType: 'JEUNE' },
      { issuer: 'https://autre-emetteur.test' }
    )
    await attendre401(guard.canActivate(contexte(`Bearer ${jeton}`).context))
  })

  it('refuse un jeton signé par une clé inconnue', async () => {
    const { privateKey } = await generateKeyPair('RS256')
    const jeton = await new SignJWT({ userId: 'jeune-1', userType: 'JEUNE' })
      .setProtectedHeader({ alg: 'RS256', kid: 'cle-de-test' })
      .setIssuer(ISSUER_TEST)
      .setExpirationTime('5m')
      .sign(privateKey)
    await attendre401(guard.canActivate(contexte(`Bearer ${jeton}`).context))
  })

  it("refuse un jeton sans type d'utilisateur reconnu", async () => {
    const jeton = await signer({ userId: 'x', userType: 'SUPPORT' })
    await attendre401(guard.canActivate(contexte(`Bearer ${jeton}`).context))
  })
})

async function attendre401(promesse: Promise<unknown>): Promise<void> {
  await promesse.then(
    () => expect.fail('aurait dû refuser'),
    e => expect(e).to.be.instanceOf(UnauthorizedException)
  )
}
