import { Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'

// Horloge injectable : les tests figent "maintenant" au lieu de dépendre de l'heure réelle.
@Injectable()
export class DateService {
  now(): DateTime {
    return DateTime.now().setZone('Europe/Paris')
  }
}
