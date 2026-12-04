import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException
} from '@nestjs/common'
import { Request } from 'express'
import { Conseiller, ConseillerRepositoryToken } from '../../domain/conseiller'
import { Jeune, JeuneRepositoryToken } from '../../domain/jeune'
import { Utilisateur } from '../../domain/utilisateur'

type RequestAuthentifiee = Request & { utilisateur?: Utilisateur }

// Simplification de l'auth OIDC de la vraie API : l'appelant se déclare via deux headers
// (x-utilisateur-type: JEUNE|CONSEILLER, x-utilisateur-id), on vérifie juste qu'il existe.
@Injectable()
export class AuthentificationGuard implements CanActivate {
  constructor(
    @Inject(JeuneRepositoryToken)
    private readonly jeuneRepository: Jeune.Repository,
    @Inject(ConseillerRepositoryToken)
    private readonly conseillerRepository: Conseiller.Repository
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestAuthentifiee>()
    const id = request.header('x-utilisateur-id')
    const type = request.header('x-utilisateur-type')

    const existe =
      id !== undefined &&
      ((type === Utilisateur.Type.JEUNE &&
        (await this.jeuneRepository.get(id)) !== undefined) ||
        (type === Utilisateur.Type.CONSEILLER &&
          (await this.conseillerRepository.get(id)) !== undefined))
    if (!existe) throw new UnauthorizedException()

    request.utilisateur = { id, type: type as Utilisateur.Type }
    return true
  }
}

export const UtilisateurConnecte = createParamDecorator(
  (_data: unknown, context: ExecutionContext): Utilisateur =>
    context.switchToHttp().getRequest<RequestAuthentifiee>().utilisateur!
)
