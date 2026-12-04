import { resoudreIpClient } from '../../src/utils/resoudre-ip-client'
import { expect } from '../utils'

const ADRESSE_SOCKET = '127.0.0.1'

describe('resoudreIpClient', () => {
  it("renvoie l'IP du paramètre for de Forwarded plutôt que x-real-ip", () => {
    // When
    const ip = resoudreIpClient(
      { forwarded: 'for=86.195.150.131', 'x-real-ip': '95.111.137.7' },
      ADRESSE_SOCKET
    )

    // Then
    expect(ip).to.equal('86.195.150.131')
  })

  it('renvoie x-real-ip quand Forwarded est absent, comme en prod sans le LB', () => {
    // When
    const ip = resoudreIpClient(
      { 'x-real-ip': '86.195.150.131' },
      ADRESSE_SOCKET
    )

    // Then
    expect(ip).to.equal('86.195.150.131')
  })

  it("renvoie l'adresse de la socket sans Forwarded ni x-real-ip", () => {
    // When
    const ip = resoudreIpClient({}, ADRESSE_SOCKET)

    // Then
    expect(ip).to.equal(ADRESSE_SOCKET)
  })

  it("lit le paramètre for quelle que soit sa casse et en présence d'autres paramètres", () => {
    // When
    const ip = resoudreIpClient(
      { forwarded: 'proto=https; For=86.195.150.131' },
      ADRESSE_SOCKET
    )

    // Then
    expect(ip).to.equal('86.195.150.131')
  })

  it('renvoie la première entrée quand Forwarded en contient plusieurs', () => {
    // When
    const ip = resoudreIpClient(
      { forwarded: 'for=1.1.1.1, for=2.2.2.2' },
      ADRESSE_SOCKET
    )

    // Then
    expect(ip).to.equal('1.1.1.1')
  })

  it("retire les guillemets, les crochets et le port d'une IPv6", () => {
    // When
    const sansPort = resoudreIpClient(
      { forwarded: 'for="[2001:db8::1]"' },
      ADRESSE_SOCKET
    )
    const avecPort = resoudreIpClient(
      { forwarded: 'for="[2001:db8::1]:4711"' },
      ADRESSE_SOCKET
    )

    // Then
    expect(sansPort).to.equal('2001:db8::1')
    expect(avecPort).to.equal('2001:db8::1')
  })

  it("retire le port d'une IPv4", () => {
    // When
    const ip = resoudreIpClient(
      { forwarded: 'for="1.2.3.4:80"' },
      ADRESSE_SOCKET
    )

    // Then
    expect(ip).to.equal('1.2.3.4')
  })

  for (const forwarded of [
    'for=unknown',
    'for=_cache',
    'for=',
    '',
    'for=pas-une-ip',
    'proto=https'
  ]) {
    it(`se replie sur x-real-ip quand Forwarded vaut « ${forwarded} »`, () => {
      // When
      const ip = resoudreIpClient(
        { forwarded, 'x-real-ip': '95.111.137.7' },
        ADRESSE_SOCKET
      )

      // Then
      expect(ip).to.equal('95.111.137.7')
    })
  }
})
