import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  PayloadTooLargeException
} from '@nestjs/common'
import { HttpStatus } from '@nestjs/common/enums/http-status.enum'
import { Response } from 'express'
import { MauvaiseCommandeError } from '../../building-blocks/types/domain-error'
import { Fichier } from '../../domain/fichier'

@Catch(PayloadTooLargeException)
export class FichierTropGrosFilter implements ExceptionFilter {
  catch(_exception: PayloadTooLargeException, host: ArgumentsHost): void {
    const reponse = host.switchToHttp().getResponse<Response>()
    reponse
      .status(HttpStatus.BAD_REQUEST)
      .json(new MauvaiseCommandeError(Fichier.MESSAGE_TAILLE_TROP_GRANDE))
  }
}
