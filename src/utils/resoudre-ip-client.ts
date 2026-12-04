import { isIP } from 'node:net'

export interface RequeteAvecIp {
  headers: { [key: string]: string | string[] | undefined }
  socket: { remoteAddress?: string }
}

export function resoudreIpClient(
  req: RequeteAvecIp,
  depuisForwarded: boolean
): string {
  if (!depuisForwarded) {
    return (
      (req.headers['x-real-ip'] as string | undefined) ??
      req.socket.remoteAddress!
    )
  }

  const forwarded = req.headers['forwarded'] as string | undefined
  if (forwarded) {
    const premiereEntree = forwarded.split(',')[0].trim()
    const forParam = premiereEntree
      .split(';')
      .find(param => param.trim().toLowerCase().startsWith('for='))
    if (forParam) {
      const valeur = forParam.split('=', 2)[1].trim()
      const ipExtrait = extraireIpDepuisFor(valeur)
      if (ipExtrait && estIpValide(ipExtrait)) {
        return ipExtrait
      }
    }
  }

  return (
    (req.headers['x-real-ip'] as string | undefined) ??
    req.socket.remoteAddress!
  )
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
    if (finCrochet !== -1) {
      return ip.slice(1, finCrochet)
    }
    return undefined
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
