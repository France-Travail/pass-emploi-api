import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  Logger,
  UnauthorizedException
} from '@nestjs/common'
import { Request } from 'express'
import { JWTPayload } from 'jose'
import { Utilisateur } from '../../domain/utilisateur'
import { JwtService } from './jwt.service'

type RequestAuthentifiee = Request & { utilisateur?: Utilisateur }

// Toutes les routes exigent un access token OIDC valide (header Authorization: Bearer).
@Injectable()
export class OidcAuthGuard implements CanActivate {
  private readonly logger = new Logger('OidcAuthGuard')

  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestAuthentifiee>()
    const accessToken = request
      .header('Authorization')
      ?.replace(/^bearer /i, '')
    if (!accessToken) {
      throw new UnauthorizedException(
        'Access token absent du header Authorization'
      )
    }

    try {
      const payload = await this.jwtService.verifier(accessToken)
      request.utilisateur = utilisateurDuJeton(payload)
    } catch (e) {
      this.logger.warn(
        `Authentification refusée : ${e instanceof Error ? e.message : e}`
      )
      throw new UnauthorizedException()
    }
    return true
  }
}

// Claims posés par pass-emploi-connect : userId (id en base) et userType.
export function utilisateurDuJeton(payload: JWTPayload): Utilisateur {
  const id = payload.userId
  const type = payload.userType
  if (
    typeof id !== 'string' ||
    !Object.values(Utilisateur.Type).includes(type as Utilisateur.Type)
  ) {
    throw new Error('Claims userId / userType absents ou invalides')
  }
  return { id, type: type as Utilisateur.Type }
}

export const UtilisateurConnecte = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Utilisateur =>
    context.switchToHttp().getRequest<RequestAuthentifiee>().utilisateur!
)
