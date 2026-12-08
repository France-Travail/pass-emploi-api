import { DateTime } from 'luxon'

export function versDateTime(date: Date): DateTime {
  return DateTime.fromJSDate(date, { zone: 'Europe/Paris' })
}
