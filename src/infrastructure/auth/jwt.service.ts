import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  createRemoteJWKSet,
  errors,
  JWTPayload,
  jwtVerify,
  JWTVerifyGetKey
} from 'jose'
import { Configuration } from '../../config/configuration'

// Vérifie les access tokens émis par le fournisseur OIDC (pass-emploi-connect) :
// signature via les clés publiques (JWKS), émetteur et expiration.
interface Emetteur {
  issuer: string
  jwks: JWTVerifyGetKey
}

@Injectable()
export class JwtService {
  private readonly issuerUrl: string
  private emetteur: Emetteur | undefined

  constructor(configService: ConfigService<Configuration, true>) {
    this.issuerUrl = configService.get('oidc.issuerUrl', { infer: true })
  }

  async verifier(token: string): Promise<JWTPayload> {
    try {
      return await this.verifierSansRetry(token)
    } catch (e) {
      // Rotation des clés côté émetteur : on recharge le JWKS une fois.
      if (e instanceof errors.JWKSNoMatchingKey) {
        this.emetteur = undefined
        return this.verifierSansRetry(token)
      }
      throw e
    }
  }

  private async verifierSansRetry(token: string): Promise<JWTPayload> {
    const { issuer, jwks } = await this.getEmetteur()
    const { payload } = await jwtVerify(token, jwks, { issuer })
    return payload
  }

  // Découverte OIDC : l'émetteur publie son identifiant exact (claim iss) et ses clés.
  private async getEmetteur(): Promise<Emetteur> {
    if (!this.emetteur) {
      const reponse = await fetch(
        `${this.issuerUrl.replace(/\/$/, '')}/.well-known/openid-configuration`
      )
      if (!reponse.ok) {
        throw new Error(`Découverte OIDC en échec (${reponse.status})`)
      }
      const { issuer, jwks_uri } = (await reponse.json()) as {
        issuer: string
        jwks_uri: string
      }
      this.emetteur = { issuer, jwks: createRemoteJWKSet(new URL(jwks_uri)) }
    }
    return this.emetteur
  }
}
