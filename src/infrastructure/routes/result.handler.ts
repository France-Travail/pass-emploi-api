import {
  BadRequestException,
  ForbiddenException,
  InternalServerErrorException,
  NotFoundException
} from '@nestjs/common'
import {
  DroitsInsuffisantsError,
  MauvaiseCommandeError,
  NonTrouveError
} from '../../building-blocks/domain-error'
import { isSuccess, Result } from '../../building-blocks/result'

// Seul endroit où une erreur métier devient un code HTTP.
export function handleResult<T>(result: Result<T>): T {
  if (isSuccess(result)) return result.data

  const { code, message } = result.error
  switch (code) {
    case NonTrouveError.CODE:
      throw new NotFoundException(message)
    case DroitsInsuffisantsError.CODE:
      throw new ForbiddenException(message)
    case MauvaiseCommandeError.CODE:
      throw new BadRequestException(message)
    default:
      throw new InternalServerErrorException(message)
  }
}
