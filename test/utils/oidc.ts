import { exportJWK, generateKeyPair, JWTPayload, SignJWT } from 'jose'
import nock from 'nock'

export const ISSUER_TEST = 'https://oidc.test'
const KID = 'cle-de-test'

export type SignerJeton = (
  claims: JWTPayload,
  options?: { issuer?: string; expiration?: string }
) => Promise<string>

// Faux fournisseur OIDC : publie sa découverte et son JWKS (via nock), et signe des
// jetons avec la clé privée correspondante. La vérification côté API reste la vraie.
export async function demarrerFournisseurOidc(): Promise<SignerJeton> {
  const { publicKey, privateKey } = await generateKeyPair('RS256')
  const jwk = { ...(await exportJWK(publicKey)), kid: KID, alg: 'RS256' }

  nock(ISSUER_TEST)
    .persist()
    .get('/.well-known/openid-configuration')
    .reply(200, { issuer: ISSUER_TEST, jwks_uri: `${ISSUER_TEST}/jwks` })
    .get('/jwks')
    .reply(200, { keys: [jwk] })

  return (claims, options = {}) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: KID })
      .setIssuer(options.issuer ?? ISSUER_TEST)
      .setIssuedAt()
      .setExpirationTime(options.expiration ?? '5m')
      .sign(privateKey)
}
