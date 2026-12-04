import { isIP } from 'node:net'

type EnTetes = { [key: string]: string | string[] | undefined }

export function resoudreIpClient(
  enTetes: EnTetes,
  adresseSocket?: string
): string {
  return (
    ipDepuisForwarded(enTetes['forwarded']) ??
    (enTetes['x-real-ip'] as string | undefined) ??
    adresseSocket ??
    ''
  )
}

function ipDepuisForwarded(
  forwarded: string | string[] | undefined
): string | undefined {
  if (typeof forwarded !== 'string') return undefined

  const premiereEntree = forwarded.split(',')[0]
  const parametreFor = premiereEntree
    .split(';')
    .map(parametre => parametre.trim())
    .find(parametre => parametre.toLowerCase().startsWith('for='))
  if (!parametreFor) return undefined

  const ip = extraireIpDepuisFor(parametreFor.slice('for='.length).trim())
  return ip && estIpValide(ip) ? ip : undefined
}

function extraireIpDepuisFor(valeur: string): string | undefined {
  if (!valeur || valeur === 'unknown' || valeur.startsWith('_')) {
    return undefined
  }

  let ip = valeur
  if (ip.startsWith('"') && ip.endsWith('"')) {
    ip = ip.slice(1, -1)
  }

  if (ip.startsWith('[')) {
    const finCrochet = ip.indexOf(']')
    return finCrochet !== -1 ? ip.slice(1, finCrochet) : undefined
  }

  const portIndex = ip.lastIndexOf(':')
  if (portIndex !== -1) {
    const avantPort = ip.slice(0, portIndex)
    if (estIpValide(avantPort)) {
      return avantPort
    }
  }

  return ip
}

function estIpValide(ip: string): boolean {
  return isIP(ip) !== 0
}
