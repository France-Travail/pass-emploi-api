import { DateTime } from 'luxon'

// Postgres stocke en UTC (timestamptz) ; le domaine raisonne à l'heure de Paris.
export function versDateTime(date: Date): DateTime {
  return DateTime.fromJSDate(date, { zone: 'Europe/Paris' })
}
